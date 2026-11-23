/**
 * Carga la base de datos de Turso (versión web) DESDE CERO:
 * borra lo que haya y deja el catálogo de ejemplo (productos con stock e imágenes),
 * el usuario admin / admin123 y ninguna venta.
 *
 * Uso:  node scripts/turso-cargar.js
 * Lee TURSO_DATABASE_URL y TURSO_AUTH_TOKEN del entorno o del archivo .env.local
 * (el que crea "vercel env pull").
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

// Credenciales: variables de entorno o .env.local
function readEnvFile(file) {
  const out = {};
  if (!fs.existsSync(file)) return out;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/.exec(line);
    if (m) out[m[1]] = m[2];
  }
  return out;
}
const envFile = readEnvFile(path.join(ROOT, '.env.local'));
const url = process.env.TURSO_DATABASE_URL || envFile.TURSO_DATABASE_URL;
const authToken = process.env.TURSO_AUTH_TOKEN || envFile.TURSO_AUTH_TOKEN;
if (!url) {
  console.error('Falta TURSO_DATABASE_URL (y TURSO_AUTH_TOKEN). Ejecuta antes: vercel env pull');
  process.exit(1);
}

// 1) Base local temporal con el catálogo (sin Turso: se fuerza el SQLite local)
const tmp = path.join(os.tmpdir(), `inventario-turso-${Date.now()}.db`);
process.env.DB_FILE = tmp;
delete process.env.TURSO_DATABASE_URL;
delete process.env.TURSO_AUTH_TOKEN;
process.env.JWT_SECRET = process.env.JWT_SECRET || 'solo-para-generar-la-base-local-temporal';

const { ensureDatabase, TABLES } = require('../server/db/init');
const { db } = require('../server/db');
const { rewrite } = require('../server/db/remote');

(async () => {
  console.log('\n  Preparando catálogo (sin ventas)...');
  await ensureDatabase({ demo: true, history: false });

  const order = [...TABLES].reverse(); // padres primero
  const data = {};
  for (const table of order) data[table] = await db.all(`SELECT * FROM ${table}`);
  await db.close();
  fs.rmSync(tmp, { force: true });

  // 2) Subir a Turso
  const { createClient } = url.startsWith('file:') ? require('@libsql/client') : require('@libsql/client/web');
  const client = createClient({ url, authToken, intMode: 'number' });
  console.log(`  Conectando a ${url.replace(/\?.*/, '')} ...`);

  await client.executeMultiple(
    'PRAGMA foreign_keys = OFF;\nDROP TRIGGER IF EXISTS trg_products_updated_at;\n'
      + TABLES.map((t) => `DROP TABLE IF EXISTS ${t};`).join('\n'),
  );
  await client.executeMultiple(rewrite(fs.readFileSync(path.join(ROOT, 'server', 'db', 'schema.sql'), 'utf8')));

  const statements = [];
  for (const table of order) {
    for (const row of data[table]) {
      const cols = Object.keys(row);
      statements.push({ sql: `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`, args: cols.map((c) => row[c]) });
    }
  }
  await client.batch(statements, 'write'); // todo o nada
  client.close();

  console.log('  Listo. Base en la nube cargada desde cero:');
  for (const table of order) console.log(`    ${table.padEnd(16)} ${data[table].length}`);
  console.log('  Usuario: admin / admin123\n');
})().catch((err) => {
  console.error('\n  [!] No se pudo cargar la base:', err.message, '\n');
  process.exit(1);
});
