/**
 * Panel principal: KPIs, alertas de stock, más vendidos y últimas ventas (con opción de eliminar).
 */
import { api } from '../api.js';
import { state } from '../state.js';
import { $, $$, esc, icon, icons, money, num, fmtDate, relTime, today, animateIn, countUp, emptyState, PAYMENT, toast, toastError, confirmDialog } from '../ui.js';
import { refreshLowBadge } from '../main.js';

export async function render(root) {
  const hello = new Date().getHours() < 12 ? 'Buenos días' : new Date().getHours() < 19 ? 'Buenas tardes' : 'Buenas noches';
  const canSell = ['admin', 'cajero'].includes(state.user.role);
  const canDelete = state.user.role === 'admin';
  root.innerHTML = `
    <div class="page-head">
      <div><h2>${hello}, ${esc(state.user.full_name.split(' ')[0])} 👋</h2><p>Este es el resumen de tu negocio hoy, ${fmtDate(today())}.</p></div>
      <div class="actions">
        ${canSell ? `<a href="#/pos" class="btn btn-success">${icon('scan-barcode')}Nueva venta</a>` : ''}
      </div>
    </div>
    <div class="grid grid-kpi mb" id="kpis">${Array.from({ length: 3 }, () => '<div class="card kpi"><div class="skeleton sk-line" style="width:50%"></div><div class="skeleton" style="height:30px;width:70%;margin-top:14px"></div><div class="skeleton sk-line" style="width:40%;margin-top:12px"></div></div>').join('')}</div>
    <div class="grid grid-2-even mb" id="stockAlerts"></div>
    <div class="grid grid-2">
      <div class="card">
        <div class="card-head">
          <div><h3>Últimas ventas</h3></div>
          ${canSell ? `<a href="#/sales" class="btn btn-ghost btn-sm">Ver historial${icon('arrow-right')}</a>` : ''}
        </div>
        <div class="table-wrap"><table class="table compact"><tbody id="recentSales"></tbody></table></div>
      </div>
      <div class="card">
        <div class="card-head"><div><h3>Más vendidos</h3><div class="hint">Este mes</div></div></div>
        <ul class="list" id="topList"><li class="list-item"><div class="skeleton sk-line w-full"></div></li></ul>
      </div>
    </div>`;

  async function load() {
    let data;
    try {
      data = await api.get('/dashboard');
    } catch (err) {
      toastError(err, 'No se pudo cargar el panel');
      return;
    }
    renderKpis(data.kpis);
    await renderStockAlerts();
    renderTop(data.topProducts);
    renderRecent(data.recentSales);
    icons();
  }

  function renderKpis(k) {
    const diff = k.sales_yesterday ? ((k.sales_today - k.sales_yesterday) / k.sales_yesterday) * 100 : null;
    const trend = diff === null ? '' : `<span class="trend ${diff >= 0 ? 'up' : 'down'}">${icon(diff >= 0 ? 'trending-up' : 'trending-down')}${Math.abs(diff).toFixed(1)}%</span> vs. ayer`;
    const showValue = state.user.role !== 'cajero';
    const cards = [
      { tone: 'green', icon: 'wallet', label: 'Ventas de hoy', value: k.sales_today, fmt: money, foot: `${num(k.sales_today_count)} venta(s) ${trend ? '· ' + trend : ''}`, href: '#/sales' },
      { tone: 'blue', icon: 'calendar-days', label: 'Ventas del mes', value: k.sales_month, fmt: money, foot: showValue ? `Ganancia estimada <strong class="text-success">${money(k.profit_month)}</strong>` : `${num(k.sales_month_count)} ventas` },
      showValue
        ? { tone: 'cyan', icon: 'warehouse', label: 'Valor del inventario', value: k.inventory_cost, fmt: money, foot: `A precio de venta: ${money(k.inventory_retail)}` }
        : { tone: 'cyan', icon: 'package', label: 'Productos activos', value: k.total_products, fmt: num, foot: `${num(k.units)} unidades en stock` },

    ];
    $('#kpis').innerHTML = cards.map((c) => `
      <${c.href ? `a href="${c.href}"` : 'div'} class="card kpi tone-${c.tone}">
        <div class="kpi-top"><span class="kpi-label">${c.label}</span><span class="kpi-icon">${icon(c.icon)}</span></div>
        <div class="kpi-value" data-v="${c.value}">0</div>
        <div class="kpi-foot">${c.foot}</div>
      </${c.href ? 'a' : 'div'}>`).join('');
    icons();
    $$('.kpi-value', root).forEach((el, i) => countUp(el, cards[i].value, cards[i].fmt));
    animateIn($$('#kpis .kpi'), { y: 16, stagger: 0.07 });
  }

  /** Alertas de stock bajo / agotados y productos por vencer (antes en Control de stock). */
  async function renderStockAlerts() {
    let a;
    try {
      a = await api.get('/stock/alerts');
    } catch {
      $('#stockAlerts').innerHTML = '';
      return;
    }
    const MAX = 5;
    const more = (n, href) => (n > MAX ? `<a href="${href}" class="btn btn-ghost btn-sm">Ver los ${n}${icon('arrow-right')}</a>` : '');
    $('#stockAlerts').innerHTML = `
      <div class="card">
        <div class="card-head"><div><h3>${icon('triangle-alert')} Stock bajo y agotados</h3><div class="hint">${a.low.length} producto(s) por reponer</div></div>
          ${more(a.low.length, '#/products?status=alert')}</div>
        ${a.low.length ? `<div class="table-wrap"><table class="table compact"><thead><tr><th>Producto</th><th class="num">Stock / mín.</th></tr></thead><tbody>
          ${a.low.slice(0, MAX).map((p) => `<tr><td><strong>${esc(p.name)}</strong></td>
            <td class="num"><strong class="${p.stock <= 0 ? 'text-danger' : 'text-warning'}">${p.stock <= 0 ? 'Agotado' : num(p.stock)}</strong> <span class="muted">/ ${num(p.min_stock)}</span></td></tr>`).join('')}
        </tbody></table></div>` : emptyState({ iconName: 'circle-check', title: 'Todo el stock está en orden' })}
      </div>
      <div class="card">
        <div class="card-head"><div><h3>${icon('calendar-clock')} Por vencer</h3><div class="hint">Próximos ${a.expiry_days} días</div></div>
          ${more(a.expiring.length, '#/products?status=expiring')}</div>
        ${a.expiring.length ? `<div class="table-wrap"><table class="table compact"><thead><tr><th>Producto</th><th class="num">Vence</th></tr></thead><tbody>
          ${a.expiring.slice(0, MAX).map((p) => `<tr><td><strong>${esc(p.name)}</strong></td>
            <td class="num"><strong class="${p.days_left < 0 ? 'text-danger' : 'text-warning'}">${p.days_left < 0 ? 'Vencido' : p.days_left === 0 ? 'Hoy' : `En ${p.days_left} día(s)`}</strong></td></tr>`).join('')}
        </tbody></table></div>` : emptyState({ iconName: 'calendar-check', title: 'Ningún producto por vencer' })}
      </div>`;
  }

  function renderTop(rows) {
    $('#topList').innerHTML = rows.length
      ? rows.map((r, i) => `
        <li class="list-item">
          <span class="rank ${i === 0 ? 'r1' : ''}">${i + 1}</span>
          <div class="grow"><strong>${esc(r.name)}</strong><small>${money(r.total)}</small></div>
          <span class="badge badge-blue">${num(r.quantity)} und.</span>
        </li>`).join('')
      : `<li>${emptyState({ iconName: 'chart-bar', title: 'Aún no hay ventas este mes' })}</li>`;
    animateIn($$('#topList .list-item'), { y: 8 });
  }

  function renderRecent(rows) {
    $('#recentSales').innerHTML = rows.length
      ? rows.map((s) => {
        const p = PAYMENT[s.payment_method] || {};
        return `<tr>
          <td><strong class="mono">${esc(s.number)}</strong><div class="muted">${relTime(s.created_at)}</div></td>
          <td><span class="badge">${icon(p.icon || 'wallet')}${p.label || s.payment_method}</span></td>
          <td class="num"><strong>${money(s.total)}</strong></td>
          ${canDelete ? `<td class="num" style="width:1%"><button class="btn btn-ghost btn-icon btn-sm" data-del="${s.id}" data-num="${esc(s.number)}" title="Eliminar venta" aria-label="Eliminar venta ${esc(s.number)}" style="color:var(--danger)">${icon('trash-2')}</button></td>` : ''}
        </tr>`;
      }).join('')
      : `<tr><td>${emptyState({ iconName: 'receipt-text', title: 'Todavía no hay ventas' })}</td></tr>`;

    $$('[data-del]', root).forEach((b) => {
      b.onclick = async () => {
        const ok = await confirmDialog({
          title: `Eliminar venta ${b.dataset.num}`,
          message: 'Los productos de esta venta volverán al stock. En Reportes quedará registrada como anulada.',
          confirmText: 'Eliminar venta',
        });
        if (!ok) return;
        try {
          await api.post(`/sales/${b.dataset.del}/cancel`, { reason: 'Venta eliminada: el cliente ya no quiso los productos' });
          toast('success', 'Venta eliminada', 'Los productos volvieron al stock');
          refreshLowBadge();
          load();
        } catch (err) { toastError(err); }
      };
    });
  }

  await load();
  // Refresca automáticamente cada 2 minutos
  const timer = setInterval(load, 120000);
  return () => clearInterval(timer);
}
