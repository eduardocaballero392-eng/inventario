/**
 * Tabla compacta de actividad (lo que hizo cada trabajador), con pestañas
 * por tipo y paginación de 10 filas: no crece sin límite aunque haya mucho movimiento.
 */
import { api } from './api.js';
import { $, $$, esc, icon, icons, num, fmtTime, emptyState, renderPagination } from './ui.js';

/** Cómo se muestra cada tipo de acción. */
export const ACTIONS = {
  turno_inicio: { label: 'Abrió caja', icon: 'lock-open', tone: 'green' },
  turno_fin: { label: 'Cerró caja', icon: 'lock', tone: 'gray' },
  venta: { label: 'Venta', icon: 'shopping-cart', tone: 'blue' },
  anulacion: { label: 'Anulación', icon: 'ban', tone: 'red' },
  cierre: { label: 'Cierre de caja', icon: 'calculator', tone: 'blue' },
  entrada: { label: 'Mercadería', icon: 'truck', tone: 'green' },
  salida: { label: 'Salida', icon: 'arrow-up-from-line', tone: 'amber' },
  merma: { label: 'Merma', icon: 'trash-2', tone: 'red' },
  ajuste: { label: 'Conteo', icon: 'sliders-horizontal', tone: 'cyan' },
  producto: { label: 'Producto', icon: 'package', tone: 'amber' },
  usuario: { label: 'Usuario', icon: 'user-cog', tone: 'gray' },
  config: { label: 'Configuración', icon: 'settings', tone: 'gray' },
};

const TABS = [
  { key: 'todo', label: 'Todo' },
  { key: 'ventas', label: 'Ventas' },
  { key: 'mercaderia', label: 'Mercadería' },
  { key: 'caja', label: 'Caja' },
  { key: 'otros', label: 'Otros' },
];

/**
 * Monta la tabla en `el`. Devuelve { load(params) } para recargar con otro día/trabajador.
 * @param {HTMLElement} el
 * @param {{ withUser?: boolean }} opts  withUser: muestra la columna "Quién" (vista de todos)
 */
export function mountActivity(el, { withUser = false } = {}) {
  const st = { user_id: '', date: '', group: 'todo', page: 1 };
  el.innerHTML = `
    <div class="act-tabs segmented" role="tablist">${TABS.map((t) => `<button data-g="${t.key}" class="${t.key === 'todo' ? 'active' : ''}">${t.label} <span class="act-n" data-n="${t.key}"></span></button>`).join('')}</div>
    <div class="table-wrap"><table class="table compact act-table"><tbody><tr><td><div class="loading-block"><span class="spinner"></span></div></td></tr></tbody></table></div>
    <div class="pagination act-pager"></div>`;

  async function draw() {
    let r;
    try {
      r = await api.get('/activity/log', { user_id: st.user_id, date: st.date, group: st.group === 'todo' ? '' : st.group, page: st.page, limit: 10 });
    } catch (err) {
      $('tbody', el).innerHTML = `<tr><td>${emptyState({ iconName: 'cloud-off', title: 'No se pudo cargar', text: err.message })}</td></tr>`;
      icons();
      return;
    }
    if (!el.isConnected) return;
    for (const t of TABS) {
      const n = $(`[data-n="${t.key}"]`, el);
      if (n) n.textContent = r.groups[t.key] ? num(r.groups[t.key]) : '';
    }
    $('tbody', el).innerHTML = r.data.length ? r.data.map((a) => {
      const k = ACTIONS[a.action] || { label: a.action, icon: 'dot', tone: 'gray' };
      return `<tr>
        <td class="act-time">${fmtTime(a.created_at)}</td>
        ${withUser ? `<td class="act-who">${esc(a.user_name || '—')}</td>` : ''}
        <td class="act-kind"><span class="act-dot tone-${k.tone}">${icon(k.icon)}</span>${esc(k.label)}</td>
        <td class="act-detail" title="${esc(a.detail || '')}">${esc(a.detail || '')}</td>
      </tr>`;
    }).join('') : `<tr><td colspan="4">${emptyState({ iconName: 'clock', title: 'Sin actividad', text: 'No hay acciones registradas aquí en esta fecha.' })}</td></tr>`;
    icons();
    const pager = $('.act-pager', el);
    if (r.total <= r.limit) pager.innerHTML = '';
    else renderPagination(pager, r, (p) => { st.page = p; draw(); });
  }

  $$('.act-tabs button', el).forEach((b) => {
    b.onclick = () => {
      st.group = b.dataset.g;
      st.page = 1;
      $$('.act-tabs button', el).forEach((x) => x.classList.toggle('active', x === b));
      draw();
    };
  });

  return {
    load(params = {}) {
      Object.assign(st, params, { page: params.keepPage ? st.page : 1 });
      return draw();
    },
  };
}
