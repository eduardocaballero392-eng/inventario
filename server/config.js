/**
 * Configuración central del servidor (leída desde variables de entorno o el archivo .env).
 * En la app de escritorio, Electron define DB_FILE dentro de la carpeta de datos del usuario.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
require('dotenv').config({ path: path.resolve(__dirname, '..', '.env'), quiet: true });

const ROOT = path.resolve(__dirname, '..');
const IS_VERCEL = Boolean(process.env.VERCEL);

// Archivo de la base de datos SQLite.
// En Vercel solo se puede escribir en /tmp (temporal: se reinicia con cada arranque en frío).
const DEFAULT_DB = IS_VERCEL ? '/tmp/inventario.db' : path.join(ROOT, 'data', 'inventario.db');
const DB_FILE = path.resolve(process.env.DB_FILE || DEFAULT_DB);

/**
 * Secreto para firmar las sesiones. Si no se define JWT_SECRET, se genera uno aleatorio
 * por instalación y se guarda junto a la base de datos (así cada cliente tiene el suyo).
 */
function loadJwtSecret() {
  if (process.env.JWT_SECRET) return process.env.JWT_SECRET;
  if (IS_VERCEL) {
    // Cada instancia de Vercel tiene su propio /tmp: sin una clave fija, una sesión iniciada
    // en una instancia sería rechazada por otra. Define JWT_SECRET en el proyecto de Vercel.
    throw new Error('Falta la variable de entorno JWT_SECRET en Vercel');
  }
  const file = path.join(path.dirname(DB_FILE), '.jwt-secret');
  try {
    const saved = fs.readFileSync(file, 'utf8').trim();
    if (saved.length >= 32) return saved;
  } catch { /* aún no existe */ }
  const secret = crypto.randomBytes(48).toString('hex');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, secret, { mode: 0o600 });
  return secret;
}

module.exports = {
  ROOT,
  IS_VERCEL,
  PUBLIC_DIR: path.join(ROOT, 'public'),
  PORT: Number(process.env.PORT) || 3000,
  JWT_SECRET: loadJwtSecret(),
  JWT_EXPIRES: process.env.JWT_EXPIRES || '12h',

  // Zona horaria del negocio (Perú = -05:00). Se usa para NOW(), CURDATE() y el cálculo de "hoy".
  TZ_OFFSET: process.env.TZ_OFFSET || '-05:00',

  db: {
    file: DB_FILE,
    // Base en la nube (Turso) para la versión web; si no se definen se usa el archivo local
    url: process.env.TURSO_DATABASE_URL || '',
    authToken: process.env.TURSO_AUTH_TOKEN || '',
  },
};
