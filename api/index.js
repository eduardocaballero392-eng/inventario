/**
 * Punto de entrada de Vercel (función serverless).
 * vercel.json redirige todas las rutas /api/* aquí.
 *
 * Versión web de demostración: la base SQLite vive en /tmp, así que en cada arranque
 * en frío se crea de nuevo con el catálogo de ejemplo (productos con stock) y sin ventas.
 */
const app = require('../server/app');
const { ensureDatabase } = require('../server/db/init');

let ready = null;

module.exports = async (req, res) => {
  if (!ready) {
    ready = ensureDatabase({ demo: true, history: false }).catch((err) => {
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
