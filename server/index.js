/**
 * Servidor LOCAL: API + frontend estático en un solo proceso.
 * Iniciar con:  npm start   (en la app de escritorio lo inicia Electron)
 * Al arrancar crea la base de datos SQLite si aún no existe.
 */
const os = require('os');
const fs = require('fs');
const path = require('path');
const express = require('express');
const config = require('./config');
const app = require('./app');
const { errorHandler } = require('./middleware/errors');
const { ensureDatabase } = require('./db/init');

if (!fs.existsSync(path.join(config.PUBLIC_DIR, 'vendor', 'chart.js'))) {
  console.log('Copiando librerías del frontend...');
  require('../scripts/copy-vendor');
}

app.use(express.static(config.PUBLIC_DIR, { index: 'index.html', maxAge: 0, etag: false, lastModified: false }));
// SPA: cualquier otra ruta GET devuelve index.html
app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api')) return next();
  res.sendFile(path.join(config.PUBLIC_DIR, 'index.html'));
});
app.use(errorHandler);

async function start() {
  try {
    const r = await ensureDatabase();
    if (r.created) console.log('\n  Base de datos nueva creada. Usuario inicial: cajero / cajero123');
  } catch (err) {
    console.error(`\n  [!] No se pudo preparar la base de datos (${config.db.file}): ${err.message}\n`);
    process.exit(1);
  }

  const server = app.listen(config.PORT, () => {
    const ips = Object.values(os.networkInterfaces())
      .flat()
      .filter((i) => i && i.family === 'IPv4' && !i.internal)
      .map((i) => `http://${i.address}:${config.PORT}`);
    console.log('');
    console.log('  ==============================================');
    console.log('   SISTEMA DE INVENTARIO Y VENTAS - EN LÍNEA');
    console.log('  ==============================================');
    console.log(`   En esta PC:          http://localhost:${config.PORT}`);
    ips.forEach((u) => console.log(`   En la red (celular): ${u}`));
    console.log('   No cierres esta ventana mientras uses el sistema.');
    console.log(`   Base de datos: conectada ✓ (${config.db.file})\n`);
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`\n  El puerto ${config.PORT} ya está en uso. ¿El sistema ya está abierto en otra ventana?\n`);
      process.exit(1);
    }
    throw err;
  });
}

start();
