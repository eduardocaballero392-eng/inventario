/**
 * Inicialización de la base de datos SQLite.
 *
 * ensureDatabase() se llama al iniciar el servidor: crea las tablas si no existen y,
 * si la base está vacía, deja el usuario admin + categorías básicas (modo "limpio").
 *
 * Modo demo (npm run db:setup / db:reset): catálogo de seed.sql + usuarios + ~45 días
 * de ventas simuladas, con un kardex coherente (el stock final coincide con seed.sql).
 */
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { db, DEFAULT_SETTINGS } = require('./index');
const { businessNow } = require('../utils/http');
const { productArtDataUrl } = require('./product-art');

const USERS = [
  { username: 'admin', password: 'admin123', full_name: 'Administrador', role: 'admin' },
];
// Hijos primero (para borrar respetando llaves foráneas)
const TABLES = ['stock_movements', 'sale_items', 'sales', 'products', 'suppliers', 'categories', 'users', 'settings'];

// ---------- utilidades ----------
const pad = (n) => String(n).padStart(2, '0');
/** Date "local del negocio" (campos UTC) -> 'YYYY-MM-DD HH:MM:SS' */
const fmt = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
function weightedPick(items, weightFn) {
  const total = items.reduce((s, it) => s + weightFn(it), 0);
  let r = Math.random() * total;
  for (const it of items) {
    r -= weightFn(it);
    if (r <= 0) return it;
  }
  return items[items.length - 1];
}

async function bulkInsert(t, table, cols, rows) {
  const sql = `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`;
  for (const row of rows) await t.run(sql, row);
}

// ---------- datos de demostración ----------
async function seedDemo(t, { history = true } = {}) {
  await t.exec(fs.readFileSync(path.join(__dirname, 'seed.sql'), 'utf8'));
  const settings = {
    business_name: 'Bodega Don Pepe',
    business_ruc: '20612345678',
    business_address: 'Av. Los Héroes 345, San Juan de Miraflores',
    business_phone: '987 123 456',
  };
  for (const [k, v] of Object.entries(settings)) await t.run('UPDATE settings SET value = ? WHERE name = ?', [v, k]);

  const userRows = await t.all('SELECT id, role FROM users');
  // Un solo usuario (admin) registra todo el historial
  const admin = userRows[0].id;
  const cashier = admin;
  const keeper = admin;

  const products = await t.all('SELECT * FROM products ORDER BY id');
  // Ilustración propia para cada producto de ejemplo
  for (const p of products) await t.run('UPDATE products SET image = ? WHERE id = ?', [productArtDataUrl(p), p.id]);
  const byId = Object.fromEntries(products.map((p) => [p.id, p]));
  const target = Object.fromEntries(products.map((p) => [p.id, p.stock])); // stock final deseado

  const popularity = { 1: 5, 2: 6, 3: 3, 4: 2, 5: 1.5, 6: 2, 7: 1 };
  const DAYS = history ? 45 : 0; // sin historial: catálogo con stock y cero ventas
  const now = businessNow();
  const events = []; // { at: Date, ... } se ordenan cronológicamente

  // 1) Ventas simuladas
  const sales = [];
  for (let d = DAYS - 1; d >= 0; d -= 1) {
    const day = new Date(now);
    day.setUTCDate(now.getUTCDate() - d);
    const weekend = [0, 5, 6].includes(day.getUTCDay());
    const count = rand(weekend ? 22 : 12, weekend ? 38 : 24);
    for (let i = 0; i < count; i += 1) {
      const at = new Date(day);
      at.setUTCHours(rand(8, 22), rand(0, 59), rand(0, 59));
      if (at > now) continue;
      const lines = new Map();
      for (let l = 0, n = rand(1, 4); l < n; l += 1) {
        const p = weightedPick(products, (x) => popularity[x.category_id] || 1);
        lines.set(p.id, (lines.get(p.id) || 0) + (p.category_id === 2 ? rand(1, 6) : rand(1, 3)));
      }
      sales.push({ at, lines });
    }
  }
  sales.sort((a, b) => a.at - b.at);
  // Dos ventas anuladas de ejemplo (en la parte temprana del historial)
  const cancelIdx = new Set([Math.floor(sales.length * 0.25), Math.floor(sales.length * 0.4)]);

  // 2) Mermas de ejemplo
  const mermas = [
    { code: '7750243001015', qty: 3, reason: 'Botellas rotas al descargar', d: 30 },
    { code: '7750168001015', qty: 2, reason: 'Producto vencido', d: 18 },
    { code: '7750182001017', qty: 1, reason: 'Envase dañado', d: 6 },
  ]
    .map((m) => ({ ...m, product: products.find((p) => p.code === m.code) }))
    .filter((m) => history && m.product);

  // 3) Consumo neto por producto -> cantidad de la entrada inicial
  const consumed = {};
  sales.forEach((s, idx) => {
    if (cancelIdx.has(idx)) return;
    s.lines.forEach((q, id) => { consumed[id] = (consumed[id] || 0) + q; });
  });
  mermas.forEach((m) => { consumed[m.product.id] = (consumed[m.product.id] || 0) + m.qty; });

  const start = new Date(now);
  start.setUTCDate(now.getUTCDate() - DAYS);
  if (history) start.setUTCHours(7, 30, 0); // sin historial: la entrada inicial queda con la hora actual
  for (const p of products) {
    const qty = target[p.id] + (consumed[p.id] || 0);
    if (qty > 0) events.push({ at: start, productId: p.id, type: 'entrada', qty, cost: p.purchase_price, reason: 'Inventario inicial', ref: 'INV-INICIAL', supplier: p.supplier_id, user: keeper });
  }
  for (const m of mermas) {
    const at = new Date(now);
    at.setUTCDate(now.getUTCDate() - m.d);
    at.setUTCHours(9, 15, 0);
    events.push({ at, productId: m.product.id, type: 'merma', qty: -m.qty, reason: m.reason, user: keeper });
  }

  // 4) Construir filas de ventas, detalle y movimientos
  const payments = [['efectivo', 55], ['yape', 33], ['plin', 12]];
  const saleRows = [];
  const itemRows = [];
  sales.forEach((s, idx) => {
    const id = idx + 1;
    const number = `B001-${String(id).padStart(8, '0')}`;
    const total = round2([...s.lines].reduce((sum, [pid, q]) => sum + byId[pid].sale_price * q, 0));
    const subtotal = round2(total / 1.18);
    const method = weightedPick(payments, (x) => x[1])[0];
    const options = [10, 20, 50, 100, 200].filter((v) => v >= total);
    const received = method === 'efectivo' ? (Math.random() < 0.3 || !options.length ? total : options[0]) : total;
    const cancelled = cancelIdx.has(idx);
    const cancelAt = new Date(s.at.getTime() + 4 * 60000);
    const user = cashier;

    saleRows.push([
      id, number, subtotal, round2(total - subtotal), 0, total, method, received, round2(received - total), user, fmt(s.at),
      cancelled ? 'anulada' : 'completada', cancelled ? admin : null, cancelled ? 'Error en el registro del cajero' : null, cancelled ? fmt(cancelAt) : null,
    ]);
    s.lines.forEach((q, pid) => {
      const p = byId[pid];
      itemRows.push([id, pid, p.code, p.name, q, p.sale_price, p.purchase_price, round2(p.sale_price * q)]);
      events.push({ at: s.at, productId: pid, type: 'venta', qty: -q, cost: p.purchase_price, reason: 'Venta', ref: number, user });
      if (cancelled) {
        events.push({ at: cancelAt, productId: pid, type: 'anulacion', qty: q, cost: p.purchase_price, reason: 'Anulación: Error en el registro del cajero', ref: number, user: admin });
      }
    });
  });

  // 5) Kardex en orden cronológico con stock antes/después
  events.sort((a, b) => a.at - b.at);
  const running = {};
  const movRows = events.map((e) => {
    const before = running[e.productId] || 0;
    running[e.productId] = before + e.qty;
    return [e.productId, e.type, e.qty, before, running[e.productId], e.cost ?? null, e.reason ?? null, e.ref ?? null, e.supplier ?? null, e.user ?? null, fmt(e.at)];
  });

  await bulkInsert(t, 'sales',
    ['id', 'number', 'subtotal', 'tax', 'discount', 'total', 'payment_method', 'amount_received', 'change_given', 'user_id', 'created_at', 'status', 'cancelled_by', 'cancel_reason', 'cancelled_at'],
    saleRows);
  await bulkInsert(t, 'sale_items', ['sale_id', 'product_id', 'product_code', 'product_name', 'quantity', 'unit_price', 'unit_cost', 'subtotal'], itemRows);
  await bulkInsert(t, 'stock_movements',
    ['product_id', 'type', 'quantity', 'stock_before', 'stock_after', 'unit_cost', 'reason', 'reference', 'supplier_id', 'user_id', 'created_at'],
    movRows);

  for (const p of products) await t.run('UPDATE products SET stock = ? WHERE id = ?', [running[p.id] || 0, p.id]);
  await t.run("UPDATE settings SET value = ? WHERE name = 'ticket_next_number'", [String(sales.length + 1)]);

  return { products: products.length, sales: sales.length, movements: movRows.length };
}

/**
 * Crea las tablas y, si no hay usuarios, carga los datos iniciales.
 * @param {{ demo?: boolean, reset?: boolean, history?: boolean }} opts  history=false: catálogo sin ventas
 * @returns {{ created: boolean, demo?: object }}
 */
async function ensureDatabase({ demo = false, reset = false, history = true } = {}) {
  if (reset) {
    await db.exec('PRAGMA foreign_keys = OFF;');
    for (const table of TABLES) await db.exec(`DROP TABLE IF EXISTS ${table};`);
    await db.exec('PRAGMA foreign_keys = ON;');
  }

  await db.exec(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  // Valores por defecto en una sola consulta (en la nube cada consulta es un viaje de red)
  const defaults = Object.entries(DEFAULT_SETTINGS);
  await db.run(`INSERT OR IGNORE INTO settings (name, value) VALUES ${defaults.map(() => '(?, ?)').join(', ')}`, defaults.flat());

  const { n } = await db.get('SELECT COUNT(*) AS n FROM users');
  if (n > 0) return { created: false };

  const users = USERS;
  const hashes = await Promise.all(users.map((u) => bcrypt.hash(u.password, 10)));
  let demoResult;
  await db.tx(async (t) => {
    for (const [i, u] of users.entries()) {
      await t.run('INSERT INTO users (username, password_hash, full_name, role) VALUES (?, ?, ?, ?)', [u.username, hashes[i], u.full_name, u.role]);
    }
    if (demo) {
      demoResult = await seedDemo(t, { history });
    } else {
      await t.run("INSERT INTO categories (name, color) VALUES ('Gaseosas','#2563eb'), ('Cervezas','#d97706'), ('Aguas','#0891b2'), ('Otros','#64748b')");
    }
  });
  return { created: true, demo: demoResult };
}

module.exports = { ensureDatabase, TABLES };
