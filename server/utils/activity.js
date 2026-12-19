/**
 * Caja (turnos) y registro de actividad de cada trabajador.
 * - El trabajador ABRE su caja indicando con cuánto empieza (sencillo).
 *   Solo con la caja abierta puede vender.
 * - Al CERRAR la caja cuenta el efectivo: el sistema compara con
 *   monto inicial + ventas en efectivo del turno.
 * - Si deja la caja abierta, se cierra sola al volver a entrar 16 horas
 *   después (con la hora de su última acción).
 * - Cada acción importante queda en activity_log con usuario y hora.
 */
const { db } = require('../db');
const { round2 } = require('./http');

const PAYMENT_METHODS = ['efectivo', 'yape', 'plin'];
const STALE_HOURS = 16;
const soles = (n) => `S/ ${Number(n).toFixed(2)}`;

/** Guarda una acción. Usar dentro de la transacción (t) cuando la haya. */
async function logActivity(t, userId, action, detail, ref = null) {
  await t.run('INSERT INTO activity_log (user_id, action, detail, ref) VALUES (?, ?, ?, ?)', [
    userId || null,
    action,
    detail ? String(detail).slice(0, 500) : null,
    ref === null || ref === undefined ? null : String(ref).slice(0, 60),
  ]);
}

/** Igual que logActivity pero nunca interrumpe la operación principal si falla. */
async function logSafe(userId, action, detail, ref) {
  try {
    await logActivity(db, userId, action, detail, ref);
  } catch (err) {
    console.error('[actividad] no se pudo registrar:', err.message);
  }
}

/** Caja abierta del usuario (o null). */
function openShift(t, userId) {
  return t.get('SELECT * FROM shifts WHERE user_id = ? AND ended_at IS NULL ORDER BY id DESC LIMIT 1', [userId]);
}

/**
 * Totales de un turno: las ventas hechas con esa caja (sales.shift_id).
 * expected_cash = monto inicial + ventas en efectivo.
 */
async function shiftSummary(t, shift) {
  const params = { sid: shift.id };
  const where = 's.shift_id = :sid';
  const pays = await t.all(
    `SELECT s.payment_method AS method, COUNT(*) AS count, COALESCE(SUM(s.total), 0) AS total
     FROM sales s WHERE ${where} AND s.status = 'completada' GROUP BY s.payment_method`,
    params
  );
  const tot = await t.get(
    `SELECT COUNT(CASE WHEN s.status='completada' THEN 1 END) AS count,
            COALESCE(SUM(CASE WHEN s.status='completada' THEN s.total END), 0) AS total,
            COUNT(CASE WHEN s.status='anulada' THEN 1 END) AS cancelled_count,
            COALESCE(SUM(CASE WHEN s.status='anulada' THEN s.total END), 0) AS cancelled_total,
            MIN(s.number) AS first_number, MAX(s.number) AS last_number
     FROM sales s WHERE ${where}`,
    params
  );
  const units = await t.get(
    `SELECT COALESCE(SUM(i.quantity), 0) AS units FROM sale_items i JOIN sales s ON s.id = i.sale_id
     WHERE ${where} AND s.status = 'completada'`,
    params
  );
  const payments = PAYMENT_METHODS.map((m) => {
    const r = pays.find((p) => p.method === m);
    return { method: m, count: r ? r.count : 0, total: round2(r ? r.total : 0) };
  });
  const cash = payments.find((p) => p.method === 'efectivo').total;
  const opening = round2(shift.opening_cash || 0);
  return {
    payments,
    count: tot.count,
    total: round2(tot.total),
    cancelled_count: tot.cancelled_count,
    cancelled_total: round2(tot.cancelled_total),
    first_number: tot.first_number,
    last_number: tot.last_number,
    units: Number(units.units),
    opening_cash: opening,
    cash_sales: cash,
    expected_cash: round2(opening + cash),
  };
}

/** Cierra una caja guardando los totales. counted = null si se cerró sola. */
async function finishShift(t, shift, { counted = null, reason = 'cierre', by = null, endedAt = null } = {}) {
  if (endedAt) await t.run('UPDATE shifts SET ended_at = ? WHERE id = ?', [endedAt, shift.id]);
  else await t.run('UPDATE shifts SET ended_at = NOW() WHERE id = ?', [shift.id]);
  const closed = await t.get('SELECT * FROM shifts WHERE id = ?', [shift.id]);
  const sum = await shiftSummary(t, closed);
  await t.run(
    `UPDATE shifts SET end_reason = ?, sales_total = ?, sales_count = ?, expected_cash = ?, counted_cash = ?, closed_by = ? WHERE id = ?`,
    [reason, sum.total, sum.count, sum.expected_cash, counted, by, shift.id]
  );
  const diff = counted === null ? null : round2(counted - sum.expected_cash);
  const result = diff === null ? 'no se contó el efectivo' : diff === 0 ? 'cuadra exacto' : diff > 0 ? `sobran ${soles(diff)}` : `faltan ${soles(-diff)}`;
  const who = reason === 'auto' ? 'Caja cerrada automáticamente (no la cerró)' : reason === 'admin' ? 'El administrador cerró su caja' : 'Cerró caja';
  await logActivity(t, shift.user_id, 'turno_fin',
    `${who}: vendió ${soles(sum.total)} (${sum.count} ventas) · debía haber ${soles(sum.expected_cash)} en efectivo${counted === null ? '' : ` · contó ${soles(counted)}`} · ${result}`,
    shift.id);
  return { ...closed, ...sum, end_reason: reason, counted, difference: diff };
}

/** Al entrar: cierra la caja que quedó abierta de hace más de 16 horas. */
async function closeStaleShift(user) {
  const open = await openShift(db, user.id);
  if (!open) return;
  const { stale } = await db.get(`SELECT ? < datetime(NOW(), '-${STALE_HOURS} hours') AS stale`, [open.started_at]);
  if (!stale) return;
  await db.tx(async (t) => {
    const last = await t.get('SELECT MAX(created_at) AS at FROM activity_log WHERE user_id = ? AND created_at >= ?', [user.id, open.started_at]);
    await finishShift(t, open, { reason: 'auto', endedAt: last?.at || open.started_at });
  });
}

module.exports = { logActivity, logSafe, openShift, shiftSummary, finishShift, closeStaleShift };
