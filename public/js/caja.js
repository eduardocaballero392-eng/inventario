/**
 * Caja del trabajador: abrir (con cuánto empieza) y cerrar (contar el efectivo).
 * Lo usan "Mi turno", "Ventas" (si la caja está cerrada) y "Trabajadores" (admin).
 */
import { api } from './api.js';
import { $, icon, icons, money, num, fmtTime, openModal, toast, toastError, withLoading, PAYMENT } from './ui.js';
import { closingHtml, printHtml } from './ticket.js';

/** Caja abierta del usuario actual, o null. */
export async function currentShift() {
  try {
    return (await api.get('/activity/current')).shift;
  } catch {
    return null;
  }
}

/** Ventana "Abrir caja". Resuelve con el turno abierto o null si se cancela. */
export function openCajaModal({ reason = '' } = {}) {
  return new Promise((resolve) => {
    let opened = null;
    const m = openModal({
      title: 'Abrir caja',
      size: 'sm',
      body: `
        ${reason ? `<div class="alert alert-info mb">${icon('info')}<div>${reason}</div></div>` : ''}
        <div class="field">
          <label>¿Con cuánto dinero empiezas en la caja?</label>
          <div class="input-group"><span class="addon">S/</span>
            <input class="input" id="opening" type="number" min="0" step="0.10" inputmode="decimal" value="0" style="font-size:20px;font-weight:650"></div>
          <span class="help">Es el sencillo para dar vuelto. Si empiezas sin dinero, deja <b>0</b>.</span>
        </div>`,
      footer: `<button class="btn btn-outline" data-close>Cancelar</button>
        <button class="btn btn-success" id="doOpen">${icon('lock-open')}Abrir caja</button>`,
      onClose: () => resolve(opened),
    });
    icons();
    const input = $('#opening', m.el);
    setTimeout(() => { input.focus(); input.select(); }, 80);
    const go = () => withLoading($('#doOpen', m.el), async () => {
      const v = input.value === '' ? 0 : Number(input.value);
      if (Number.isNaN(v) || v < 0) { input.focus(); return toast('warning', 'Monto no válido', 'Escribe 0 o un monto mayor'); }
      try {
        opened = (await api.post('/activity/open', { opening_cash: v })).shift;
        toast('success', 'Caja abierta', `Empiezas con ${money(v)}. ¡Buenas ventas!`);
        m.close();
      } catch (err) { toastError(err); }
    });
    $('#doOpen', m.el).onclick = go;
    input.onkeydown = (e) => { if (e.key === 'Enter') go(); };
  });
}

/**
 * Ventana "Cerrar caja". shift = turno abierto (de /activity/current o /activity/day).
 * adminFor: nombre del trabajador cuando el administrador cierra la caja de otro.
 */
export function closeCajaModal(shift, { adminFor = '' } = {}) {
  return new Promise((resolve) => {
    let closed = null;
    const m = openModal({
      title: adminFor ? `Cerrar la caja de ${adminFor}` : 'Cerrar caja',
      sub: `Abierta a las ${fmtTime(shift.started_at)} con ${money(shift.opening_cash)}`,
      body: `
        <div class="grid" style="gap:8px">
          <div class="cash-row"><span>${icon('wallet')}Monto inicial</span><strong>${money(shift.opening_cash)}</strong></div>
          ${shift.payments.map((p) => `<div class="cash-row"><span>${icon(PAYMENT[p.method]?.icon || 'wallet')}${PAYMENT[p.method]?.label || p.method} <span class="muted">(${num(p.count)})</span></span><strong>${money(p.total)}</strong></div>`).join('')}
          <div class="cash-row total"><span>Total vendido</span><strong>${money(shift.total)}</strong></div>
          <div class="cash-row expect"><span>${icon('banknote')}Debe haber en efectivo</span><strong>${money(shift.expected_cash)}</strong></div>
          <div class="muted text-sm">Monto inicial ${money(shift.opening_cash)} + ventas en efectivo ${money(shift.cash_sales)}${shift.cancelled_count ? ` · ${num(shift.cancelled_count)} venta(s) anulada(s)` : ''}</div>
          <div class="field mt-2"><label>¿Cuánto efectivo hay en la caja? (cuenta todo, incluido el sencillo)</label>
            <div class="input-group"><span class="addon">S/</span>
              <input class="input" id="counted" type="number" min="0" step="0.10" inputmode="decimal" placeholder="${shift.expected_cash.toFixed(2)}" style="font-size:20px;font-weight:650"></div></div>
          <div id="diff"></div>
        </div>`,
      footer: `<button class="btn btn-outline" data-close>Cancelar</button>
        <button class="btn btn-primary" id="doClose">${icon('lock')}Cerrar caja</button>`,
      onClose: () => resolve(closed),
    });
    icons();
    const input = $('#counted', m.el);
    setTimeout(() => input.focus(), 80);
    input.oninput = () => {
      const d = Math.round((Number(input.value) - shift.expected_cash) * 100) / 100;
      $('#diff', m.el).innerHTML = input.value === '' ? '' : d === 0
        ? `<div class="badge badge-green">${icon('check')}La caja cuadra exacto</div>`
        : `<div class="badge ${d > 0 ? 'badge-blue' : 'badge-red'}">${d > 0 ? 'Sobran' : 'Faltan'} ${money(Math.abs(d))}</div>`;
      icons();
    };
    const go = () => withLoading($('#doClose', m.el), async () => {
      if (input.value === '' || Number(input.value) < 0) {
        input.focus();
        return toast('warning', 'Falta el efectivo contado', 'Cuenta el dinero de la caja y escribe el monto');
      }
      try {
        closed = await api.post('/activity/close', { counted_cash: Number(input.value), ...(adminFor ? { shift_id: shift.id } : {}) });
        const d = closed.difference;
        toast(d === 0 ? 'success' : 'warning', 'Caja cerrada', d === 0 ? 'La caja cuadra exacto' : `${d > 0 ? 'Sobran' : 'Faltan'} ${money(Math.abs(d))}`);
        printHtml(closingHtml({ ...closed, from: closed.started_at.slice(0, 10), to: closed.ended_at.slice(0, 10), counted: closed.counted }));
        m.close();
      } catch (err) { toastError(err); }
    });
    $('#doClose', m.el).onclick = go;
    input.onkeydown = (e) => { if (e.key === 'Enter') go(); };
  });
}
