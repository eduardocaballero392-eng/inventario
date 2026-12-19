/**
 * Mi turno: la caja del trabajador y lo que hizo en el día.
 * - Arriba: su caja (abrir con el monto inicial / cerrar contando el efectivo).
 * - Resumen del día y las cajas del día (la actividad detallada está en Trabajadores).
 * - Caja: solo ve lo suyo. Administrador: elige trabajador y fecha
 *   (#/turno?user=ID&date=YYYY-MM-DD) y puede cerrar una caja que quedó abierta.
 */
import { api } from '../api.js';
import { state, ROLE_LABELS } from '../state.js';
import { $, $$, esc, icon, icons, money, num, fmtDate, fmtTime, today, animateIn, PAYMENT } from '../ui.js';
import { openCajaModal, closeCajaModal } from '../caja.js';

/** "3 h 15 min" */
export function duration(min) {
  const m = Math.max(0, Math.round(Number(min) || 0));
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
}

const diffBadge = (d) => (d === null || d === undefined
  ? '<span class="muted">—</span>'
  : d === 0 ? '<span class="badge badge-green">Cuadra</span>'
    : `<span class="badge ${d > 0 ? 'badge-blue' : 'badge-red'}">${d > 0 ? 'Sobran' : 'Faltan'} ${money(Math.abs(d))}</span>`);

export async function render(root, params = {}) {
  const isAdmin = state.user.role === 'admin';
  let userId = isAdmin && params.user ? Number(params.user) : state.user.id;
  let date = /^\d{4}-\d{2}-\d{2}$/.test(params.date || '') ? params.date : today();
  const workers = isAdmin ? await api.get('/users').catch(() => []) : [];

  root.innerHTML = `
    <div class="page-head">
      <div><h2 id="tHead">Mi turno</h2><p id="tSub"></p></div>
      <div class="actions turno-filters">
        ${isAdmin ? `<select class="select" id="who" title="Trabajador">${workers.map((u) => `<option value="${u.id}" ${u.id === userId ? 'selected' : ''}>${esc(u.full_name)}${u.active ? '' : ' (inactivo)'}</option>`).join('')}</select>` : ''}
      </div>
    </div>
    <div id="cajaPanel" class="mb"></div>
    <div class="grid grid-kpi mb" id="kpis"></div>
    <div class="card mb" id="shiftsCard" hidden>
      <div class="card-head"><div><h3>Cajas del día</h3><div class="hint">Con cuánto abrió, cuánto vendió y cuánto contó al cerrar</div></div></div>
      <div class="table-wrap"><table class="table compact" id="shiftsTable"></table></div>
    </div>`;
  icons();

  let timer = null;

  function cajaPanel(d) {
    const u = d.user;
    const self = u.id === state.user.id;
    const open = d.shifts.find((s) => s.open);
    const isToday = date === today();
    if (open) {
      return `<div class="card caja-hero is-open">
        <div class="caja-state"><span class="caja-icon">${icon('lock-open')}</span>
          <div><strong>Caja abierta</strong><small>Desde las ${fmtTime(open.started_at)}${open.started_at.slice(0, 10) !== date ? ` del ${fmtDate(open.started_at)}` : ''} · ${duration(open.minutes)}</small></div></div>
        <div class="caja-stats">
          <div><small>Empezó con</small><strong>${money(open.opening_cash)}</strong></div>
          <div><small>Ventas</small><strong>${num(open.count)}</strong></div>
          <div><small>Vendido</small><strong>${money(open.total)}</strong></div>
          <div><small>Efectivo en caja</small><strong>${money(open.expected_cash)}</strong></div>
        </div>
        <div class="caja-actions">
          <button class="btn btn-outline" id="closeCaja">${icon('lock')}${self ? 'Cerrar caja' : 'Cerrar su caja'}</button>
        </div>
      </div>`;
    }
    if (self && isToday) {
      return `<div class="card caja-hero is-closed">
        <div class="caja-state"><span class="caja-icon">${icon('lock')}</span>
          <div><strong>Tu caja está cerrada</strong><small>Ábrela para empezar a vender. Te preguntará con cuánto dinero empiezas.</small></div></div>
        <div class="caja-actions"><button class="btn btn-success btn-lg" id="openCaja">${icon('lock-open')}Abrir caja</button></div>
      </div>`;
    }
    return `<div class="card caja-hero is-closed">
      <div class="caja-state"><span class="caja-icon">${icon('lock')}</span>
        <div><strong>${d.shifts.length ? 'Caja cerrada' : 'No abrió caja este día'}</strong>
        <small>${d.shifts.length ? `Trabajó ${duration(d.minutes)} en ${num(d.shifts.length)} caja(s)` : 'No hay ventas ni caja registradas.'}</small></div></div>
    </div>`;
  }

  async function load(quiet = false) {
    let d;
    try {
      d = await api.get('/activity/day', { user_id: userId, date });
    } catch (err) {
      $('#cajaPanel').innerHTML = `<div class="card card-body">${esc(err.message)}</div>`;
      return;
    }
    if (!root.isConnected || !$('#kpis')) return;
    const u = d.user;
    const self = u.id === state.user.id;
    $('#tHead').textContent = self ? 'Mi turno' : `Turno de ${u.full_name}`;
    $('#tSub').textContent = `${date === today() ? 'Hoy, ' : ''}${fmtDate(date)} · ${ROLE_LABELS[u.role] || ''}`;

    // Caja
    $('#cajaPanel').innerHTML = cajaPanel(d);
    $('#openCaja')?.addEventListener('click', async () => { if (await openCajaModal()) load(); });
    $('#closeCaja')?.addEventListener('click', async () => {
      const open = d.shifts.find((s) => s.open);
      if (await closeCajaModal(open, { adminFor: self ? '' : u.full_name })) load();
    });

    // Resumen del día
    const s = d.sales;
    const pay = s.payments.filter((p) => p.count).map((p) => `${PAYMENT[p.method].label} ${money(p.total)}`).join(' · ') || 'Sin ventas';
    const mv = d.moves.filter((m) => m.count);
    const mvLabels = { entrada: 'Llegó', salida: 'Salida', merma: 'Merma', ajuste: 'Conteo' };
    $('#kpis').innerHTML = `
      <div class="card kpi tone-green"><div class="kpi-top"><span class="kpi-label">Vendido en el día</span><span class="kpi-icon">${icon('wallet')}</span></div>
        <div class="kpi-value">${money(s.total)}</div><div class="kpi-foot">${esc(pay)}</div></div>
      <div class="card kpi tone-blue"><div class="kpi-top"><span class="kpi-label">Ventas</span><span class="kpi-icon">${icon('receipt-text')}</span></div>
        <div class="kpi-value">${num(s.count)}</div><div class="kpi-foot">${num(s.units)} productos</div></div>
      <div class="card kpi tone-red"><div class="kpi-top"><span class="kpi-label">Anuladas</span><span class="kpi-icon">${icon('ban')}</span></div>
        <div class="kpi-value">${num(s.cancelled_count)}</div><div class="kpi-foot">${s.cancelled_count ? `Por ${money(s.cancelled_total)}` : 'Ninguna'}</div></div>
      <div class="card kpi tone-amber"><div class="kpi-top"><span class="kpi-label">Mercadería</span><span class="kpi-icon">${icon('truck')}</span></div>
        <div class="kpi-value">${num(mv.reduce((a, m) => a + m.count, 0))}</div><div class="kpi-foot">${esc(mv.map((m) => `${mvLabels[m.type]}: ${num(m.count)}`).join(' · ') || 'Sin registros')}</div></div>`;

    // Cajas del día
    $('#shiftsCard').hidden = !d.shifts.length;
    $('#shiftsTable').innerHTML = `
      <thead><tr><th>Abrió</th><th>Cerró</th><th class="num">Empezó con</th><th class="num">Vendido</th><th class="num hide-sm">Debía haber</th><th class="num hide-sm">Contó</th><th>Resultado</th></tr></thead>
      <tbody>${d.shifts.map((x) => `<tr>
        <td>${fmtTime(x.started_at)}</td>
        <td>${x.open ? '<span class="badge badge-green">Abierta</span>' : `${fmtTime(x.ended_at)}${x.end_reason === 'auto' ? ' <span class="muted">(sola)</span>' : x.end_reason === 'admin' ? ' <span class="muted">(admin)</span>' : ''}`}</td>
        <td class="num">${money(x.opening_cash)}</td>
        <td class="num"><strong>${money(x.total)}</strong><div class="muted">${num(x.count)} ventas</div></td>
        <td class="num hide-sm">${money(x.expected_cash)}</td>
        <td class="num hide-sm">${x.counted_cash === null || x.counted_cash === undefined ? '—' : money(x.counted_cash)}</td>
        <td>${x.open ? '<span class="muted">En curso</span>' : diffBadge(x.difference)}</td>
      </tr>`).join('')}</tbody>`;

    icons();
    if (quiet) return; // refresco automático: sin animación
    animateIn($$('#kpis .kpi'), { stagger: 0.05 });
  }

  $('#who')?.addEventListener('change', (e) => { userId = Number(e.target.value); load(); });

  await load();
  // Con la caja abierta, los números se actualizan solos cada minuto
  timer = setInterval(() => { if (date === today() && document.visibilityState === 'visible' && !document.querySelector('.modal')) load(true); }, 60000);
  return () => clearInterval(timer);
}
