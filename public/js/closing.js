/**
 * Resumen de caja por fechas (Reportes, solo administrador): lo vendido por
 * forma de pago en un periodo, opcionalmente de un trabajador.
 * El cierre de cada turno lo hace el trabajador en "Mi turno" (ver caja.js).
 */
import { api } from './api.js';
import { $, icon, icons, money, num, fmtDate, openModal, toastError, PAYMENT } from './ui.js';
import { closingHtml, printHtml } from './ticket.js';

/** @param {{from: string, to?: string, user_id?: number|string}} range */
export async function openClosing(range) {
  let c;
  try {
    c = await api.get('/sales/closing', range);
  } catch (err) {
    toastError(err);
    return;
  }
  const label = c.from === c.to ? fmtDate(c.from) : `${fmtDate(c.from)} al ${fmtDate(c.to)}`;
  const m = openModal({
    title: `Resumen de caja · ${label}`,
    sub: c.user_name ? `Ventas de ${c.user_name}` : 'Ventas de todos los trabajadores',
    body: `
      <div class="grid" style="gap:10px">
        ${c.payments.map((p) => `<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;border:1px solid var(--border);border-radius:10px">
          <span>${icon(PAYMENT[p.method]?.icon || 'wallet')} <strong>${PAYMENT[p.method]?.label || p.method}</strong> <span class="muted">(${num(p.count)} ventas)</span></span>
          <strong>${money(p.total)}</strong></div>`).join('')}
        <div style="display:flex;justify-content:space-between;padding:12px;border-radius:10px;background:var(--success-soft);font-size:1.15rem">
          <strong>Total vendido</strong><strong>${money(c.total)}</strong></div>
        <div class="muted text-sm">${num(c.count)} ventas · ${num(c.units)} productos${c.cancelled_count ? ` · ${num(c.cancelled_count)} anulada(s) por ${money(c.cancelled_total)}` : ''}</div>
        <div class="muted text-sm">El cuadre de efectivo de cada trabajador está en <b>Trabajadores</b> (cajas abiertas y cerradas con su monto inicial).</div>
      </div>`,
    footer: `<button class="btn btn-outline" data-close>Cerrar</button>
      <button class="btn btn-primary" id="printClose">${icon('printer')}Imprimir</button>`,
  });
  icons();

  $('#printClose', m.el).onclick = () => printHtml(closingHtml(c));
}
