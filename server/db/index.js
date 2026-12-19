/**
 * Base de datos SQLite embebida (node:sqlite, incluido en Node/Electron).
 * Todo vive en un solo archivo (config.db.file); no requiere instalar MySQL.
 *
 * API mínima usada por todas las rutas:
 *   db.all(sql, params)   -> filas
 *   db.get(sql, params)   -> primera fila o undefined
 *   db.run(sql, params)   -> { insertId, affectedRows }
 *   db.tx(async (t) => {...})  -> transacción; `t` tiene all/get/run
 *
 * Los parámetros pueden ser posicionales (?) o con nombre (:nombre).
 * Se registran NOW() y CURDATE() con la hora local del negocio (TZ_OFFSET)
 * y un LIKE que ignora mayúsculas y tildes ("lucia" encuentra "Lucía").
 */
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const config = require('../config');
const { businessNow } = require('../utils/http');

let conn = null;
const statements = new Map();

const pad = (n) => String(n).padStart(2, '0');
function nowString() {
  const d = businessNow();
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}`;
}

const fold = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const likeCache = new Map();
function likeRegex(pattern) {
  let re = likeCache.get(pattern);
  if (!re) {
    const body = fold(pattern)
      .split('')
      .map((ch) => (ch === '%' ? '.*' : ch === '_' ? '.' : ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))
      .join('');
    re = new RegExp(`^${body}$`, 's');
    if (likeCache.size > 500) likeCache.clear();
    likeCache.set(pattern, re);
  }
  return re;
}

function open() {
  if (conn) return conn;
  fs.mkdirSync(path.dirname(config.db.file), { recursive: true });
  conn = new DatabaseSync(config.db.file);
  // Modo más seguro ante cortes de luz: cada transacción se escribe al disco antes de confirmar
  // y todo queda en un solo archivo .db (fácil de copiar).
  conn.exec('PRAGMA journal_mode = DELETE; PRAGMA synchronous = FULL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  conn.function('NOW', () => nowString());
  conn.function('CURDATE', () => nowString().slice(0, 10));
  conn.function('like', { deterministic: true }, (pattern, value) => {
    if (pattern === null || value === null) return null;
    return likeRegex(pattern).test(fold(value)) ? 1 : 0;
  });
  return conn;
}

/** Traduce errores de SQLite a los códigos que ya maneja el resto del sistema. */
function mapError(err) {
  const msg = err.message || '';
  if (/UNIQUE constraint failed/i.test(msg)) err.code = 'ER_DUP_ENTRY';
  else if (/FOREIGN KEY constraint failed/i.test(msg)) err.code = 'ER_ROW_IS_REFERENCED_2';
  else if (/no such table/i.test(msg)) err.code = 'ER_NO_SUCH_TABLE';
  return err;
}

const toValue = (v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);

function prepare(sql) {
  let entry = statements.get(sql);
  if (!entry) {
    // Nombres de parámetros usados en el SQL (se ignoran los que vengan de más en el objeto)
    const names = [...new Set([...sql.matchAll(/(?<![:\w]):([A-Za-z_]\w*)/g)].map((m) => m[1]))];
    entry = { stmt: open().prepare(sql), names };
    statements.set(sql, entry);
  }
  return entry;
}

function call(method, sql, params) {
  try {
    const { stmt, names } = prepare(sql);
    if (Array.isArray(params)) return stmt[method](...params.map(toValue));
    if (!names.length) return stmt[method]();
    const named = {};
    for (const n of names) named[n] = toValue(params[n]);
    return stmt[method](named);
  } catch (err) {
    throw mapError(err);
  }
}

const executor = {
  async all(sql, params = {}) {
    return call('all', sql, params);
  },
  async get(sql, params = {}) {
    return call('get', sql, params);
  },
  async run(sql, params = {}) {
    const r = call('run', sql, params);
    return { insertId: Number(r.lastInsertRowid), affectedRows: Number(r.changes) };
  },
  /** Ejecuta un script SQL con varias sentencias (esquema, datos de ejemplo). */
  async exec(sql) {
    try {
      open().exec(sql);
    } catch (err) {
      throw mapError(err);
    }
  },
};

// Las transacciones se ejecutan una por una (SQLite tiene una sola conexión de escritura)
let queue = Promise.resolve();

const localDb = {
  ...executor,

  /** Ejecuta `fn` dentro de una transacción; hace rollback si algo falla. */
  tx(fn) {
    const run = async () => {
      open().exec('BEGIN IMMEDIATE');
      try {
        const result = await fn(executor);
        conn.exec('COMMIT');
        return result;
      } catch (err) {
        try { conn.exec('ROLLBACK'); } catch { /* ya cerrada */ }
        throw err;
      }
    };
    const p = queue.then(run, run);
    queue = p.catch(() => {});
    return p;
  },

  async close() {
    if (conn) {
      statements.clear();
      conn.close();
      conn = null;
    }
  },
};

// Versión web: si hay credenciales de Turso se usa la base en la nube; si no, el archivo SQLite local
const db = config.db.url ? require('./remote').createRemoteDb() : localDb;

/** Lee toda la configuración del negocio como objeto { clave: valor }. */
async function getSettings(t = db) {
  const rows = await t.all('SELECT name, value FROM settings');
  return Object.fromEntries(rows.map((r) => [r.name, r.value]));
}

const DEFAULT_SETTINGS = {
  business_name: 'Mi Minimarket',
  business_ruc: '',
  business_address: '',
  business_phone: '',
  business_logo: '',
  currency_symbol: 'S/',
  currency_code: 'PEN',
  tax_name: 'IGV',
  tax_rate: '18',
  tax_included: '1',
  ticket_series: 'B001',
  ticket_next_number: '1',
  ticket_footer: '¡Gracias por su compra! Vuelva pronto.',
  expiry_alert_days: '30',
  allow_negative_stock: '0',
};

module.exports = { db, getSettings, DEFAULT_SETTINGS, nowString };
