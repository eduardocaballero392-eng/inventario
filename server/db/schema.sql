-- =====================================================================
--  SISTEMA DE INVENTARIO Y PUNTO DE VENTA - Esquema de base de datos
--  Motor: SQLite (archivo local, incluido en la aplicación)
--  Las fechas se guardan como texto 'YYYY-MM-DD HH:MM:SS' en la hora local
--  del negocio (NOW() y CURDATE() las registra server/db/index.js).
--  Se aplica automáticamente al iniciar el sistema.
-- =====================================================================

-- Usuarios del sistema y su rol
CREATE TABLE IF NOT EXISTS users (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  username       TEXT    NOT NULL COLLATE NOCASE UNIQUE,
  password_hash  TEXT    NOT NULL,
  full_name      TEXT    NOT NULL,
  role           TEXT    NOT NULL CHECK (role IN ('admin','cajero')),
  active         INTEGER NOT NULL DEFAULT 1,
  last_login     TEXT    NULL,
  created_at     TEXT    NOT NULL DEFAULT (NOW())
);

-- Categorías de productos (Gaseosas, Cervezas, ...)
CREATE TABLE IF NOT EXISTS categories (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT NOT NULL COLLATE NOCASE UNIQUE,
  color       TEXT NOT NULL DEFAULT '#2563eb',
  created_at  TEXT NOT NULL DEFAULT (NOW())
);

-- Proveedores / distribuidores
CREATE TABLE IF NOT EXISTS suppliers (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL COLLATE NOCASE,
  ruc         TEXT    NULL,
  phone       TEXT    NULL,
  email       TEXT    NULL,
  address     TEXT    NULL,
  contact     TEXT    NULL,
  notes       TEXT    NULL,
  active      INTEGER NOT NULL DEFAULT 1,
  created_at  TEXT    NOT NULL DEFAULT (NOW())
);
CREATE INDEX IF NOT EXISTS idx_suppliers_name ON suppliers (name);

-- Catálogo de productos. El stock solo cambia a través de stock_movements.
-- La imagen se guarda en la base como data URL reducida en el navegador.
CREATE TABLE IF NOT EXISTS products (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  code            TEXT    NOT NULL COLLATE NOCASE UNIQUE,
  name            TEXT    NOT NULL COLLATE NOCASE,
  category_id     INTEGER NULL REFERENCES categories(id) ON DELETE SET NULL,
  brand           TEXT    NULL,
  presentation    TEXT    NULL,
  purchase_price  REAL    NOT NULL DEFAULT 0,
  sale_price      REAL    NOT NULL DEFAULT 0,
  stock           INTEGER NOT NULL DEFAULT 0,
  min_stock       INTEGER NOT NULL DEFAULT 0,
  supplier_id     INTEGER NULL REFERENCES suppliers(id) ON DELETE SET NULL,
  image           TEXT    NULL,
  expiry_date     TEXT    NULL,
  active          INTEGER NOT NULL DEFAULT 1,
  created_at      TEXT    NOT NULL DEFAULT (NOW()),
  updated_at      TEXT    NOT NULL DEFAULT (NOW()),
  CHECK (purchase_price >= 0 AND sale_price >= 0 AND min_stock >= 0)
);
CREATE INDEX IF NOT EXISTS idx_products_name ON products (name);

-- Equivalente a "ON UPDATE CURRENT_TIMESTAMP" de MySQL
CREATE TRIGGER IF NOT EXISTS trg_products_updated_at
AFTER UPDATE ON products FOR EACH ROW WHEN NEW.updated_at = OLD.updated_at
BEGIN
  UPDATE products SET updated_at = NOW() WHERE id = NEW.id;
END;

-- Kardex: cada cambio de stock queda registrado con usuario y motivo
CREATE TABLE IF NOT EXISTS stock_movements (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id    INTEGER NOT NULL REFERENCES products(id),
  type          TEXT    NOT NULL CHECK (type IN ('entrada','salida','venta','merma','ajuste','anulacion')),
  quantity      INTEGER NOT NULL,          -- positivo suma, negativo resta
  stock_before  INTEGER NOT NULL,
  stock_after   INTEGER NOT NULL,
  unit_cost     REAL    NULL,
  reason        TEXT    NULL,
  reference     TEXT    NULL,              -- N° de factura, N° de venta, etc.
  supplier_id   INTEGER NULL REFERENCES suppliers(id) ON DELETE SET NULL,
  user_id       INTEGER NULL REFERENCES users(id),
  created_at    TEXT    NOT NULL DEFAULT (NOW())
);
CREATE INDEX IF NOT EXISTS idx_movements_product ON stock_movements (product_id);
CREATE INDEX IF NOT EXISTS idx_movements_date ON stock_movements (created_at);

-- Cabecera de ventas
CREATE TABLE IF NOT EXISTS sales (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  number           TEXT    NOT NULL UNIQUE,   -- Ej: B001-00000123
  subtotal         REAL    NOT NULL,          -- base imponible
  tax              REAL    NOT NULL,          -- impuesto (IGV)
  discount         REAL    NOT NULL DEFAULT 0,
  total            REAL    NOT NULL,
  payment_method   TEXT    NOT NULL CHECK (payment_method IN ('efectivo','tarjeta','transferencia','yape','plin')),
  amount_received  REAL    NOT NULL DEFAULT 0,
  change_given     REAL    NOT NULL DEFAULT 0,
  customer_name    TEXT    NULL,
  customer_doc     TEXT    NULL,
  notes            TEXT    NULL,
  status           TEXT    NOT NULL DEFAULT 'completada' CHECK (status IN ('completada','anulada')),
  user_id          INTEGER NULL REFERENCES users(id),
  cancelled_by     INTEGER NULL REFERENCES users(id),
  cancel_reason    TEXT    NULL,
  cancelled_at     TEXT    NULL,
  created_at       TEXT    NOT NULL DEFAULT (NOW()),
  shift_id         INTEGER NULL                -- caja (turno) en la que se vendió
);
CREATE INDEX IF NOT EXISTS idx_sales_date ON sales (created_at);

-- Detalle de ventas (se guarda nombre y precio del momento de la venta)
CREATE TABLE IF NOT EXISTS sale_items (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  sale_id       INTEGER NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  product_id    INTEGER NOT NULL REFERENCES products(id),
  product_code  TEXT    NOT NULL,
  product_name  TEXT    NOT NULL,
  quantity      INTEGER NOT NULL CHECK (quantity > 0),
  unit_price    REAL    NOT NULL,
  unit_cost     REAL    NOT NULL DEFAULT 0,
  subtotal      REAL    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_items_sale ON sale_items (sale_id);
CREATE INDEX IF NOT EXISTS idx_items_product ON sale_items (product_id);

-- Configuración clave/valor (datos del negocio, impuestos, ticket, logo...)
CREATE TABLE IF NOT EXISTS settings (
  name   TEXT NOT NULL PRIMARY KEY,
  value  TEXT NULL
);

-- Turnos de caja: el trabajador ABRE su caja (con el sencillo inicial) y la CIERRA
-- contando el efectivo. Solo se puede vender con la caja abierta.
-- (server/db/init.js agrega las columnas nuevas a bases ya existentes)
CREATE TABLE IF NOT EXISTS shifts (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id        INTEGER NOT NULL REFERENCES users(id),
  started_at     TEXT    NOT NULL DEFAULT (NOW()),
  ended_at       TEXT    NULL,
  end_reason     TEXT    NULL,                 -- 'cierre' (cerró caja) | 'auto' (no la cerró) | 'admin'
  opening_cash   REAL    NOT NULL DEFAULT 0,   -- con cuánto empezó (sencillo)
  sales_total    REAL    NULL,                 -- al cerrar: total vendido
  sales_count    INTEGER NULL,
  expected_cash  REAL    NULL,                 -- monto inicial + ventas en efectivo
  counted_cash   REAL    NULL,                 -- lo que contó el trabajador
  closed_by      INTEGER NULL REFERENCES users(id)
);
CREATE INDEX IF NOT EXISTS idx_shifts_user ON shifts (user_id, started_at);
CREATE INDEX IF NOT EXISTS idx_shifts_date ON shifts (started_at);

-- Registro de actividad: qué hizo cada trabajador y a qué hora
CREATE TABLE IF NOT EXISTS activity_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id     INTEGER NULL REFERENCES users(id),
  action      TEXT    NOT NULL,               -- turno_inicio, turno_fin, venta, anulacion, entrada, merma, ...
  detail      TEXT    NULL,
  ref         TEXT    NULL,                   -- id de la venta, N° de documento, etc.
  created_at  TEXT    NOT NULL DEFAULT (NOW())
);
CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_log (user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_activity_date ON activity_log (created_at);
