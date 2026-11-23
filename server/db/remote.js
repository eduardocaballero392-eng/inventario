/**
 * Base de datos en la nube (Turso / libSQL) para la versión web en Vercel.
 * Se activa cuando existen TURSO_DATABASE_URL y TURSO_AUTH_TOKEN; si no, se usa el SQLite local.
 *
 * Ofrece la misma API que la base local (all/get/run/tx/exec/close). Como en el servidor
 * remoto no se pueden registrar funciones propias, el SQL se traduce antes de enviarlo:
 *   NOW()     -> datetime('now', '<desfase>')   (hora local del negocio)
 *   CURDATE() -> date('now', '<desfase>')
 *   col LIKE :q -> la columna se compara sin tildes (igual que en la versión local)
 */
const config = require('../config');

// Desfase horario del negocio como modificador de SQLite, p. ej. '-300 minutes'
function offsetModifier() {
  const m = /^([+-])(\d{2}):(\d{2})$/.exec(config.TZ_OFFSET) || ['', '-', '05', '00'];
  const minutes = (Number(m[2]) * 60 + Number(m[3])) * (m[1] === '-' ? -1 : 1);
  return `'${minutes} minutes'`;
}

// Quita tildes en SQL (lower() de SQLite solo cubre ASCII, por eso se incluyen las mayúsculas)
const ACCENTS = [['á', 'a'], ['é', 'e'], ['í', 'i'], ['ó', 'o'], ['ú', 'u'], ['ñ', 'n'], ['ü', 'u'],
  ['Á', 'a'], ['É', 'e'], ['Í', 'i'], ['Ó', 'o'], ['Ú', 'u'], ['Ñ', 'n'], ['Ü', 'u']];
const foldSql = (expr) => ACCENTS.reduce((e, [from, to]) => `replace(${e}, '${from}', '${to}')`, `lower(${expr})`);
const fold = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const rewriteCache = new Map();
/** Traduce el SQL del sistema al dialecto del servidor remoto. */
function rewrite(sql) {
  let out = rewriteCache.get(sql);
  if (out === undefined) {
    const mod = offsetModifier();
    out = sql
      .replace(/\bNOW\(\)/g, `datetime('now', ${mod})`)
      .replace(/\bCURDATE\(\)/g, `date('now', ${mod})`)
      .replace(/([A-Za-z_][\w.]*) LIKE (:[A-Za-z_]\w*)/g, (_m, col, param) => `${foldSql(col)} LIKE ${param}`);
    rewriteCache.set(sql, out);
  }
  return out;
}

const toValue = (v) => (v === undefined ? null : typeof v === 'boolean' ? (v ? 1 : 0) : v);

/** Prepara { sql, args } con parámetros posicionales (?) o con nombre (:nombre). */
function statement(sql, params) {
  const text = rewrite(sql);
  if (Array.isArray(params)) return { sql: text, args: params.map(toValue) };
  const names = [...new Set([...sql.matchAll(/(?<![:\w]):([A-Za-z_]\w*)/g)].map((m) => m[1]))];
  if (!names.length) return { sql: text, args: [] };
  const likeParams = new Set([...sql.matchAll(/LIKE :([A-Za-z_]\w*)/g)].map((m) => m[1]));
  const args = {};
  for (const n of names) {
    const v = toValue(params[n]);
    args[n] = likeParams.has(n) && typeof v === 'string' ? fold(v) : v;
  }
  return { sql: text, args };
}

/** Traduce errores de libSQL a los códigos que ya maneja el resto del sistema. */
function mapError(err) {
  const msg = err.message || '';
  if (/UNIQUE constraint failed/i.test(msg)) err.code = 'ER_DUP_ENTRY';
  else if (/FOREIGN KEY constraint failed/i.test(msg)) err.code = 'ER_ROW_IS_REFERENCED_2';
  else if (/no such table/i.test(msg)) err.code = 'ER_NO_SUCH_TABLE';
  return err;
}

const toRows = (r) => r.rows.map((row) => Object.fromEntries(r.columns.map((c, i) => [c, row[i]])));

/** all/get/run/exec sobre el cliente o sobre una transacción abierta. */
function executorFor(target) {
  const execute = async (sql, params) => {
    try {
      return await target.execute(statement(sql, params));
    } catch (err) {
      throw mapError(err);
    }
  };
  return {
    async all(sql, params = {}) { return toRows(await execute(sql, params)); },
    async get(sql, params = {}) { return toRows(await execute(sql, params))[0]; },
    async run(sql, params = {}) {
      const r = await execute(sql, params);
      return { insertId: Number(r.lastInsertRowid ?? 0), affectedRows: Number(r.rowsAffected) };
    },
    async exec(sql) {
      try { await target.executeMultiple(rewrite(sql)); } catch (err) { throw mapError(err); }
    },
  };
}

function createRemoteDb() {
  // file: solo para pruebas locales; en Vercel se usa el cliente web (HTTP, sin módulos nativos)
  const { createClient } = config.db.url.startsWith('file:') ? require('@libsql/client') : require('@libsql/client/web');
  const client = createClient({ url: config.db.url, authToken: config.db.authToken || undefined, intMode: 'number' });
  return {
    ...executorFor(client),
    client,

    /** Ejecuta `fn` dentro de una transacción; hace rollback si algo falla. */
    async tx(fn) {
      const t = await client.transaction('write');
      try {
        const result = await fn(executorFor(t));
        await t.commit();
        return result;
      } catch (err) {
        try { await t.rollback(); } catch { /* ya cerrada */ }
        throw mapError(err);
      } finally {
        t.close();
      }
    },

    async close() { client.close(); },
  };
}

module.exports = { createRemoteDb, rewrite, statement };
