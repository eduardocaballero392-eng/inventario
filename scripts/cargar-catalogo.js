/**
 * Agrega el catálogo de minimarket a una base que YA está en uso, sin borrar nada.
 *
 *   npm run catalogo              -> agrega categorías, proveedores y productos que falten,
 *                                    con el stock de ejemplo (queda como "Inventario inicial")
 *   npm run catalogo -- --sin-stock -> los agrega con stock 0 (para contar la mercadería real)
 *
 * Usa la misma base que el sistema: el archivo local, o Turso si TURSO_DATABASE_URL está definido.
 * Los productos que ya existen (mismo código) no se tocan.
 */
const config = require('../server/config');
const { db } = require('../server/db');
const { ensureDatabase, insertCatalog } = require('../server/db/init');
const { applyMovement } = require('../server/utils/stock');

async function main() {
  const withStock = !process.argv.includes('--sin-stock');
  console.log(`\nBase de datos: ${config.db.url ? 'Turso (nube)' : config.db.file}`);
  await ensureDatabase();

  const admin = await db.get("SELECT id FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
  const result = await db.tx(async (t) => {
    const added = await insertCatalog(t, { withStock: false });
    if (withStock) {
      const settings = { allow_negative_stock: '0' };
      for (const p of added.products) {
        if (p.stock > 0) {
          await applyMovement(t, {
            productId: p.id, type: 'entrada', quantity: p.stock, unitCost: p.purchase_price,
            reason: 'Inventario inicial', reference: 'INV-INICIAL', supplierId: p.supplier_id, userId: admin?.id ?? null,
          }, settings);
        }
      }
    }
    return added;
  });

  console.log(`  ✓ Categorías nuevas:  ${result.categories}`);
  console.log(`  ✓ Proveedores nuevos: ${result.suppliers}`);
  console.log(`  ✓ Productos nuevos:   ${result.products.length}${withStock ? ' (con stock de ejemplo)' : ' (con stock 0)'}`);
  if (!result.products.length) console.log('  • El catálogo ya estaba completo: no se agregó nada.');
  console.log('');
}

main()
  .catch((err) => {
    console.error(`\n  [ERROR] ${err.code || ''} ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => db.close());
