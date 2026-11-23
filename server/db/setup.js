/**
 * Preparación manual de la base de datos SQLite (opcional: el servidor la crea solo al iniciar).
 *
 *   npm run db:setup         -> crea las tablas y carga datos de demostración si está vacía
 *   npm run db:setup:clean   -> crea las tablas y deja SOLO el usuario admin + categorías básicas
 *   npm run db:reset         -> BORRA todas las tablas y vuelve a cargar la demostración
 */
const config = require('../config');
const { db } = require('./index');
const { ensureDatabase } = require('./init');

async function main() {
  const args = process.argv.slice(2);
  const reset = args.includes('--reset');
  const demo = !args.includes('--clean');
  console.log(`\nBase de datos: ${config.db.file}`);

  const r = await ensureDatabase({ demo, reset });
  if (reset) console.log('  ✓ Tablas anteriores eliminadas');
  console.log('  ✓ Tablas creadas / verificadas');

  if (!r.created) {
    console.log('  • La base ya tiene usuarios: no se cargan datos de ejemplo (usa "npm run db:reset" para reiniciar).\n');
    return;
  }
  if (r.demo) console.log(`  ✓ Demo: ${r.demo.products} productos, ${r.demo.sales} ventas, ${r.demo.movements} movimientos de stock`);
  console.log('\n  Listo. Usuario administrador:  admin / admin123');
  if (demo) console.log('  Cajero: cajero / cajero123   |   Almacenero: almacen / almacen123');
  console.log('  IMPORTANTE: cambia las contraseñas desde el módulo Usuarios.\n');
}

main()
  .catch((err) => {
    console.error(`\n  [ERROR] ${err.code || ''} ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => db.close());
