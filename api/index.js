/**
 * Punto de entrada de Vercel (función serverless).
 * vercel.json redirige todas las rutas /api/* aquí.
 *
 * Versión web de demostración: la base SQLite vive en /tmp, así que en cada arranque
 * en frío se crea de nuevo con los datos de ejemplo (productos, usuarios y ~45 días de ventas).
 */
const app = require('../server/app');
const { ensureDatabase } = require('../server/db/init');

let ready = null;

module.exports = async (req, res) => {
  if (!ready) {
    ready = ensureDatabase({ demo: true }).catch((err) => {
      ready = null; // reintentar en la siguiente petición
      throw err;
    });
  }
  try {
    await ready;
  } catch (err) {
    console.error('No se pudo preparar la base de datos:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: 'No se pudo preparar la base de datos' }));
  }
  return app(req, res);
};
