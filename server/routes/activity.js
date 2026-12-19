/**
 * Caja (turnos) y actividad por trabajador.
 * - Cada trabajador (rol Caja) abre y cierra SU caja y solo ve SU actividad.
 * - El administrador ve la de todos, el resumen del equipo y puede cerrar
 *   la caja que un trabajador dejó abierta.
 */
const express = require('express');
const { db } = require('../db');
const { authorize } = require('../middleware/auth');
const { HttpError, validate, localDate, round2, pagination } = require('../utils/http');
const { logActivity, openShift, shiftSummary, finishShift } = require('../utils/activity');

const router = express.Router();

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const PAYMENT_METHODS = ['efectivo', 'yape', 'plin'];
const MOVE_TYPES = ['entrada', 'salida', 'merma', 'ajuste'];
// Filtros de la tabla de actividad
const GROUPS = {
  ventas: ['venta', 'anulacion'],
  mercaderia: ['entrada', 'salida', 'merma', 'ajuste'],
  caja: ['turno_inicio', 'turno_fin', 'cierre'],
  otros: ['producto', 'usuario', 'config'],
};

const toDate = (s) => new Date(`${String(s).replace(' ', 'T')}Z`);
const minutesBetween = (a, b) => Math.max(0, Math.round((toDate(b) - toDate(a)) / 60000));
const soles = (n) => `S/ ${Number(n).toFixed(2)}`;

/** Usuario cuya actividad se consulta: el trabajador solo puede verse a sí mismo. */
function targetUser(req) {
  if (req.user.role !== 'admin') return req.user.id;
  return req.query.user_id ? Number(req.query.user_id) : null; // admin sin user_id = todos
}
const dayOf = (req) => (DATE_RE.test(req.query.date || '') ? req.query.date : localDate());

/** Turnos con duración y totales (los abiertos se calculan en vivo). */
async function describeShifts(shifts, now) {
  const out = [];
  for (const s of shifts) {
    const sum = await shiftSummary(db, s);
    out.push({
      ...s,
      ...sum,
      open: !s.ended_at,
      minutes: minutesBetween(s.started_at, s.ended_at || now),
      difference: s.counted_cash === null || s.counted_cash === undefined ? null : round2(s.counted_cash - sum.expected_cash),
    });
  }
  return out;
}

// ---------- Mi caja: estado actual ----------
router.get('/current', async (req, res) => {
  const shift = await openShift(db, req.user.id);
  if (!shift) return res.json({ shift: null });
  const { now } = await db.get('SELECT NOW() AS now');
  res.json({ shift: (await describeShifts([shift], now))[0] });
});

// ---------- Abrir caja ----------
router.post('/open', async (req, res) => {
  const { opening_cash } = validate(req.body, {
    opening_cash: { type: 'number', required: true, min: 0, max: 100000, label: 'El monto inicial' },
  });
  const id = await db.tx(async (t) => {
    if (await openShift(t, req.user.id)) throw new HttpError(409, 'Tu caja ya está abierta');
    const info = await t.run('INSERT INTO shifts (user_id, opening_cash) VALUES (?, ?)', [req.user.id, round2(opening_cash)]);
    await logActivity(t, req.user.id, 'turno_inicio', `Abrió caja con ${soles(opening_cash)}`, info.insertId);
    return info.insertId;
  });
  const shift = await db.get('SELECT * FROM shifts WHERE id = ?', [id]);
  const { now } = await db.get('SELECT NOW() AS now');
  res.status(201).json({ shift: (await describeShifts([shift], now))[0] });
});

// ---------- Cerrar caja ----------
// El trabajador cierra la suya; el admin puede cerrar la de otro (shift_id) si la dejó abierta.
router.post('/close', async (req, res) => {
  const data = validate(req.body, {
    counted_cash: { type: 'number', required: true, min: 0, max: 10000000, label: 'El efectivo contado' },
    shift_id: { type: 'integer', min: 1, label: 'El turno' },
  });
  const result = await db.tx(async (t) => {
    let shift;
    if (data.shift_id && req.user.role === 'admin') {
      shift = await t.get('SELECT * FROM shifts WHERE id = ? AND ended_at IS NULL', [data.shift_id]);
    } else {
      shift = await openShift(t, req.user.id);
    }
    if (!shift) throw new HttpError(409, 'No hay una caja abierta para cerrar');
    const byAdmin = shift.user_id !== req.user.id;
    return finishShift(t, shift, { counted: round2(data.counted_cash), reason: byAdmin ? 'admin' : 'cierre', by: req.user.id });
  });
  const u = await db.get('SELECT full_name FROM users WHERE id = ?', [result.user_id]);
  res.json({ ...result, user_name: u?.full_name || null });
});

// ---------- Un día de un trabajador (o de todos, para el admin) ----------
router.get('/day', async (req, res) => {
  const userId = targetUser(req);
  const date = dayOf(req);
  const params = { from: `${date} 00:00:00`, to: `${date} 23:59:59`, uid: userId };
  const byUser = (col) => (userId ? ` AND ${col} = :uid` : '');

  const [user, nowRow, shifts, sales, payments, units, moves] = await Promise.all([
    userId ? db.get('SELECT id, username, full_name, role, active FROM users WHERE id = ?', [userId]) : null,
    db.get('SELECT NOW() AS now'),
    db.all(
      `SELECT sh.*, u.full_name AS user_name FROM shifts sh JOIN users u ON u.id = sh.user_id
       WHERE (sh.started_at BETWEEN :from AND :to OR (sh.ended_at IS NULL AND sh.started_at < :from))${byUser('sh.user_id')}
       ORDER BY sh.started_at`,
      params
    ),
    db.get(
      `SELECT COUNT(CASE WHEN status='completada' THEN 1 END) AS count,
              COALESCE(SUM(CASE WHEN status='completada' THEN total END), 0) AS total,
              COUNT(CASE WHEN status='anulada' THEN 1 END) AS cancelled_count,
              COALESCE(SUM(CASE WHEN status='anulada' THEN total END), 0) AS cancelled_total
       FROM sales WHERE created_at BETWEEN :from AND :to${byUser('user_id')}`,
      params
    ),
    db.all(
      `SELECT payment_method AS method, COUNT(*) AS count, COALESCE(SUM(total), 0) AS total
       FROM sales WHERE status='completada' AND created_at BETWEEN :from AND :to${byUser('user_id')}
       GROUP BY payment_method`,
      params
    ),
    db.get(
      `SELECT COALESCE(SUM(i.quantity), 0) AS units FROM sale_items i JOIN sales s ON s.id = i.sale_id
       WHERE s.status='completada' AND s.created_at BETWEEN :from AND :to${byUser('s.user_id')}`,
      params
    ),
    db.all(
      `SELECT type, COUNT(*) AS count, COALESCE(SUM(ABS(quantity)), 0) AS units
       FROM stock_movements WHERE type IN ('entrada','salida','merma','ajuste')
         AND created_at BETWEEN :from AND :to${byUser('user_id')} GROUP BY type`,
      params
    ),
  ]);
  if (userId && !user) throw new HttpError(404, 'Trabajador no encontrado');

  const sh = await describeShifts(shifts, nowRow.now);
  res.json({
    date,
    now: nowRow.now,
    user,
    shifts: sh,
    minutes: sh.reduce((s, x) => s + x.minutes, 0),
    sales: {
      count: sales.count,
      total: round2(sales.total),
      cancelled_count: sales.cancelled_count,
      cancelled_total: round2(sales.cancelled_total),
      units: Number(units.units),
      payments: PAYMENT_METHODS.map((m) => {
        const r = payments.find((p) => p.method === m);
        return { method: m, count: r ? r.count : 0, total: round2(r ? r.total : 0) };
      }),
    },
    moves: MOVE_TYPES.map((t) => {
      const r = moves.find((m) => m.type === t);
      return { type: t, count: r ? r.count : 0, units: r ? Number(r.units) : 0 };
    }),
  });
});

// ---------- Registro de actividad (paginado y filtrable) ----------
router.get('/log', async (req, res) => {
  const userId = targetUser(req);
  const date = dayOf(req);
  const { page, limit, offset } = pagination(req.query, 10);
  const where = ['a.created_at BETWEEN :from AND :to'];
  const params = { from: `${date} 00:00:00`, to: `${date} 23:59:59` };
  if (userId) { where.push('a.user_id = :uid'); params.uid = userId; }
  const group = GROUPS[req.query.group];
  if (group) where.push(`a.action IN (${group.map((g) => `'${g}'`).join(', ')})`);
  const whereSql = where.join(' AND ');

  const [{ total }, data, counts] = await Promise.all([
    db.get(`SELECT COUNT(*) AS total FROM activity_log a WHERE ${whereSql}`, params),
    db.all(
      `SELECT a.id, a.user_id, a.action, a.detail, a.ref, a.created_at, u.full_name AS user_name
       FROM activity_log a LEFT JOIN users u ON u.id = a.user_id
       WHERE ${whereSql} ORDER BY a.created_at DESC, a.id DESC LIMIT :limit OFFSET :offset`,
      { ...params, limit, offset }
    ),
    // Cantidad por grupo para las pestañas (sin el filtro de grupo)
    db.all(
      `SELECT a.action, COUNT(*) AS n FROM activity_log a
       WHERE a.created_at BETWEEN :from AND :to${userId ? ' AND a.user_id = :uid' : ''} GROUP BY a.action`,
      params
    ),
  ]);
  const groups = { todo: counts.reduce((s, c) => s + c.n, 0) };
  for (const [k, actions] of Object.entries(GROUPS)) groups[k] = counts.filter((c) => actions.includes(c.action)).reduce((s, c) => s + c.n, 0);
  res.json({ data, total, page, limit, groups });
});

// ---------- Resumen del equipo en un día (solo admin) ----------
router.get('/team', authorize(), async (req, res) => {
  const date = dayOf(req);
  const params = { from: `${date} 00:00:00`, to: `${date} 23:59:59` };

  const [users, nowRow, shifts, sales, moves] = await Promise.all([
    db.all('SELECT id, username, full_name, role, active FROM users ORDER BY active DESC, full_name'),
    db.get('SELECT NOW() AS now'),
    db.all(
      `SELECT * FROM shifts WHERE started_at BETWEEN :from AND :to OR (ended_at IS NULL AND started_at < :from)
       ORDER BY started_at`,
      params
    ),
    db.all(
      `SELECT user_id, COUNT(CASE WHEN status='completada' THEN 1 END) AS count,
              COALESCE(SUM(CASE WHEN status='completada' THEN total END), 0) AS total,
              COALESCE(SUM(CASE WHEN status='completada' AND payment_method='efectivo' THEN total END), 0) AS cash,
              COUNT(CASE WHEN status='anulada' THEN 1 END) AS cancelled
       FROM sales WHERE created_at BETWEEN :from AND :to GROUP BY user_id`,
      params
    ),
    db.all(
      `SELECT user_id, COUNT(*) AS count FROM stock_movements
       WHERE type IN ('entrada','salida','merma','ajuste') AND created_at BETWEEN :from AND :to GROUP BY user_id`,
      params
    ),
  ]);

  const all = await describeShifts(shifts, nowRow.now);
  const team = users.map((u) => {
    const sh = all.filter((s) => s.user_id === u.id);
    const s = sales.find((x) => x.user_id === u.id);
    const m = moves.find((x) => x.user_id === u.id);
    return {
      ...u,
      shifts: sh,
      open_shift: sh.find((x) => x.open) || null,
      minutes: sh.reduce((t, x) => t + x.minutes, 0),
      sales_count: s ? s.count : 0,
      sales_total: round2(s ? s.total : 0),
      cash_total: round2(s ? s.cash : 0),
      cancelled: s ? s.cancelled : 0,
      moves: m ? m.count : 0,
    };
  }).filter((u) => u.active || u.shifts.length || u.sales_count || u.moves);

  res.json({ date, now: nowRow.now, team });
});

module.exports = router;
