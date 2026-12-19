/**
 * Trabajadores (solo administrador): la caja de cada trabajador en el día
 * (abierta / cerrada, con cuánto empezó, cuánto vendió, si cuadró),
 * la actividad de todos y, debajo, sus cuentas.
 */
import { api } from '../api.js';
import { ROLE_LABELS } from '../state.js';
import { $, $$, esc, icon, icons, money, num, fmtDate, fmtTime, today, emptyState, animateIn, initials, toastError } from '../ui.js';
import { duration } from './turno.js';
import { closeCajaModal } from '../caja.js';
import { mountActivity } from '../activity-table.js';
import { render as renderUsers } from './users.js';

const ROLE_BADGE = { admin: 'badge-blue', cajero: 'badge-green' };

export async function render(root) {
  let date = today();

  root.innerHTML = `
    <div class="page-head">
      <div><h2>Trabajadores</h2><p>La caja de cada uno: a qué hora abrió, cuánto vendió y si cuadró al cerrar.</p></div>
      <div class="actions turno-filters">
        <input class="input" type="date" id="day" value="${date}" max="${today()}" title="Día">
        <button class="btn btn-outline" id="todayBtn">${icon('calendar-check')}Hoy</button>
      </div>
    </div>
    <div class="team-grid mb" id="team"><div class="card card-body"><div class="skeleton sk-line" style="width:60%"></div></div></div>
    <div class="card mb">
      <div class="card-head"><div><h3>Actividad de todos</h3><div class="hint" id="feedHint"></div></div>
        <select class="select" id="feedWho" style="width:auto;min-width:200px"><option value="">Todos los trabajadores</option></select></div>
      <div id="feed"></div>
    </div>
    <div id="usersBox"></div>`;
  icons();

  const feed = mountActivity($('#feed'), { withUser: true });

  async function load() {
    $('#feedHint').textContent = date === today() ? 'Hoy' : fmtDate(date);
    let team;
    try {
      team = await api.get('/activity/team', { date });
    } catch (err) {
      toastError(err);
      return;
    }
    if (!root.isConnected || !$('#team')) return;

    $('#team').innerHTML = team.team.map((u) => {
      const open = u.open_shift;
      const closed = u.shifts.filter((s) => !s.open);
      const last = closed[closed.length - 1];
      let status;
      if (open) status = `<span class="badge badge-green">${icon('lock-open')}Caja abierta desde ${fmtTime(open.started_at)}</span>`;
      else if (last) {
        const d = last.difference;
        const res = d === null ? 'sin contar' : d === 0 ? 'cuadró' : d > 0 ? `sobró ${money(d)}` : `faltó ${money(-d)}`;
        status = `<span class="badge ${d !== null && d < 0 ? 'badge-red' : ''}">${icon('lock')}Cerró ${fmtTime(last.ended_at)} · ${res}</span>`;
      } else status = `<span class="badge">${icon('moon')}No abrió caja</span>`;
      return `<div class="card card-body worker-card">
        <div class="w-head">
          <div class="avatar">${esc(initials(u.full_name))}</div>
          <div style="min-width:0;flex:1"><strong class="w-name">${esc(u.full_name)}</strong>
            <span class="badge ${ROLE_BADGE[u.role] || ''}">${ROLE_LABELS[u.role] || u.role}</span>${u.active ? '' : ' <span class="badge">Inactivo</span>'}</div>
        </div>
        <div>${status}</div>
        <div class="w-stats">
          <div class="w-stat"><small>Vendió</small><strong>${money(u.sales_total)}</strong></div>
          <div class="w-stat"><small>Ventas</small><strong>${num(u.sales_count)}</strong></div>
          <div class="w-stat"><small>${open ? 'Efectivo en caja' : 'Efectivo vendido'}</small><strong>${money(open ? open.expected_cash : u.cash_total)}</strong></div>
          <div class="w-stat"><small>Horas</small><strong>${u.shifts.length ? duration(u.minutes) : '—'}</strong></div>
          <div class="w-stat"><small>Anuladas</small><strong style="${u.cancelled ? 'color:var(--danger)' : ''}">${num(u.cancelled)}</strong></div>
          <div class="w-stat"><small>Mercadería</small><strong>${num(u.moves)}</strong></div>
        </div>
        <div class="flex gap-2">
          <a class="btn btn-outline btn-sm grow" style="flex:1" href="#/turno?user=${u.id}&date=${date}">${icon('list-checks')}Ver detalle</a>
          ${open ? `<button class="btn btn-ghost btn-sm" data-close="${u.id}" title="Si el trabajador se fue sin cerrar su caja">${icon('lock')}Cerrar su caja</button>` : ''}
        </div>
      </div>`;
    }).join('') || `<div class="card">${emptyState({ iconName: 'users', title: 'Sin trabajadores', text: 'Crea las cuentas de tus trabajadores abajo.' })}</div>`;
    icons();

    $$('[data-close]').forEach((b) => {
      b.onclick = async () => {
        const u = team.team.find((x) => x.id === Number(b.dataset.close));
        if (await closeCajaModal(u.open_shift, { adminFor: u.full_name })) load();
      };
    });

    const sel = $('#feedWho');
    const keep = sel.value;
    sel.innerHTML = `<option value="">Todos los trabajadores</option>${team.team.map((u) => `<option value="${u.id}">${esc(u.full_name)}</option>`).join('')}`;
    sel.value = keep;
    feed.load({ date, user_id: sel.value });
    animateIn($$('#team .worker-card'), { stagger: 0.05 });
  }

  $('#day').onchange = (e) => { if (e.target.value) { date = e.target.value; load(); } };
  $('#todayBtn').onclick = () => { date = today(); $('#day').value = date; load(); };
  $('#feedWho').onchange = (e) => feed.load({ date, user_id: e.target.value });

  await Promise.all([load(), renderUsers($('#usersBox'))]);
}
