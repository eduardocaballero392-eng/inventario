/**
 * Ilustraciones SVG de los productos de ejemplo.
 *
 * Cada producto recibe un dibujo propio según su envase (botella, lata, bidón, caja,
 * bolsa, pack o paquete), con los colores de la marca y el nombre en la etiqueta.
 * Se guardan en products.image como data URL (image/svg+xml) al cargar la demo.
 */

// Colores por producto: [envase/cuerpo, etiqueta, texto de la etiqueta, fondo]
const STYLES = {
  'Inca Kola':       ['#f6c90e', '#1d4ed8', '#ffffff', '#fff7d1'],
  'Coca-Cola':       ['#3b1d12', '#e11d2a', '#ffffff', '#fde4e6'],
  'Coca-Cola Sin Azúcar': ['#3b1d12', '#111111', '#e11d2a', '#ececec'],
  Sprite:            ['#16a34a', '#0b6b31', '#facc15', '#dcfce7'],
  Fanta:             ['#f97316', '#1e3a8a', '#ffffff', '#ffedd5'],
  Pepsi:             ['#1e2a5a', '#0b5cad', '#ffffff', '#dbeafe'],
  Guaraná:           ['#15803d', '#166534', '#fde047', '#dcfce7'],
  'Kola Real':       ['#7f1d1d', '#dc2626', '#ffffff', '#fee2e2'],
  Pilsen:            ['#7a4a12', '#14532d', '#f5d061', '#ecfccb'],
  Cristal:           ['#7a4a12', '#dc2626', '#ffffff', '#fee2e2'],
  'Cusqueña':        ['#6b3f10', '#c9a227', '#3b2208', '#fef3c7'],
  'Cusqueña Negra':  ['#2b1a0e', '#1f1f1f', '#d4af37', '#f1e7d0'],
  'Cusqueña Trigo':  ['#8a5a14', '#e0a526', '#3b2208', '#fef3c7'],
  'Arequipeña':      ['#7a4a12', '#1e3a8a', '#fde68a', '#e0e7ff'],
  Corona:            ['#f2c14e', '#ffffff', '#1e3a8a', '#fef9c3'],
  Heineken:          ['#0f7a3d', '#0f5d2f', '#ffffff', '#dcfce7'],
  'San Luis':        ['#bae6fd', '#0284c7', '#ffffff', '#e0f2fe'],
  'San Luis Con Gas': ['#bae6fd', '#075985', '#ffffff', '#e0f2fe'],
  Cielo:             ['#cffafe', '#06b6d4', '#ffffff', '#ecfeff'],
  'San Mateo':       ['#dbeafe', '#1e40af', '#ffffff', '#e0e7ff'],
  'Volt Maca':       ['#facc15', '#111827', '#facc15', '#fef9c3'],
  'Volt Ginseng':    ['#ef4444', '#111827', '#fca5a5', '#fee2e2'],
  'Red Bull':        ['#cbd5e1', '#1e3a8a', '#f43f5e', '#e2e8f0'],
  Monster:           ['#111111', '#111111', '#84cc16', '#e5e7eb'],
  Frugos:            ['#f97316', '#fb923c', '#ffffff', '#ffedd5'],
  Pulp:              ['#fdba74', '#ea580c', '#ffffff', '#ffedd5'],
  Cifrut:            ['#a3e635', '#65a30d', '#ffffff', '#ecfccb'],
  Lays:              ['#facc15', '#dc2626', '#ffffff', '#fef9c3'],
  Doritos:           ['#dc2626', '#111111', '#facc15', '#fee2e2'],
  Cuates:            ['#ea580c', '#7c2d12', '#fde68a', '#ffedd5'],
  Karinto:           ['#b45309', '#78350f', '#fde68a', '#fef3c7'],
  'Inka Chips':      ['#16a34a', '#fde047', '#14532d', '#dcfce7'],
  Hielo:             ['#e0f2fe', '#38bdf8', '#ffffff', '#f0f9ff'],
  Vasos:             ['#ffffff', '#94a3b8', '#ffffff', '#f1f5f9'],
  'Carbón':          ['#262626', '#f97316', '#ffffff', '#f5f5f4'],
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** Elige la paleta: primero por variante (p. ej. "Cusqueña Negra"), luego por marca o palabra clave. */
function styleFor(p) {
  const keys = Object.keys(STYLES).sort((a, b) => b.length - a.length);
  const name = `${p.brand || ''} ${p.name}`;
  const hit = keys.find((k) => p.name.includes(k)) || keys.find((k) => k === p.brand) || keys.find((k) => name.includes(k));
  return STYLES[hit] || ['#64748b', '#334155', '#ffffff', '#f1f5f9'];
}

/** Texto corto para la etiqueta (marca o primera palabra del nombre). */
function labelText(p) {
  if (p.brand && p.brand !== 'Genérico') return p.brand.replace('Inka Chips', 'Chifles').replace('Karinto', 'Maní');
  return p.name.split(' ')[0];
}

/** Texto de etiqueta: tamaño fijo legible y, si no entra, se comprime al ancho disponible. */
function tag(x, y, text, maxW, size, ink, weight = 800) {
  if (!text) return '';
  const fit = text.length * size * 0.62 > maxW ? ` textLength="${maxW}" lengthAdjust="spacingAndGlyphs"` : '';
  return `<text x="${x}" y="${y}" text-anchor="middle" font-size="${size}" font-weight="${weight}" fill="${ink}"${fit}>${esc(text)}</text>`;
}

function kindFor(p) {
  const pres = (p.presentation || '').toLowerCase();
  if (pres.startsWith('pack')) return 'pack';
  if (pres.startsWith('lata')) return 'can';
  if (pres.startsWith('bidón') || pres.startsWith('bidon')) return 'jug';
  if (pres.startsWith('caja')) return 'carton';
  if (pres.startsWith('paquete')) return 'cups';
  if (pres.startsWith('bolsa')) return /hielo|carb/i.test(p.name) ? 'sack' : 'chips';
  return 'bottle';
}

// ---------- formas (dibujadas en el cuadro central 200 x 200) ----------
function bottle(body, label, ink, text, { big = false, glass = false } = {}) {
  const w = big ? 74 : 60; // ancho del cuerpo
  const x = 100 - w / 2;
  const top = big ? 34 : 40;
  return `
    <rect x="${100 - 9}" y="${top - 14}" width="18" height="12" rx="3" fill="${label}"/>
    <path d="M${100 - 8} ${top - 2} h16 v14 c0 8 ${w / 2 - 8} 12 ${w / 2 - 8} 26 V166 a12 12 0 0 1 -12 12 H${x + 12} a12 12 0 0 1 -12 -12 V${top + 38} c0 -14 ${w / 2 - 8} -18 ${w / 2 - 8} -26 z"
      fill="${body}" ${glass ? 'fill-opacity=".92"' : ''}/>
    <path d="M${x + 7} ${top + 46} V160" stroke="#fff" stroke-opacity=".35" stroke-width="5" stroke-linecap="round"/>
    <rect x="${x}" y="${top + 66}" width="${w}" height="${big ? 48 : 42}" fill="${label}"/>
    ${tag(100, top + 66 + (big ? 30 : 27), text, w - 8, big ? 15 : 13, ink)}`;
}

function can(body, label, ink, text, cx = 100, scale = 1) {
  const w = 56 * scale;
  const h = 104 * scale;
  const x = cx - w / 2;
  const y = 178 - h;
  const fs = Math.round(13 * scale);
  return `
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${8 * scale}" fill="${body}"/>
    <rect x="${x + 4 * scale}" y="${y - 5 * scale}" width="${w - 8 * scale}" height="${9 * scale}" rx="${4 * scale}" fill="#cbd5e1"/>
    <rect x="${x}" y="${y + h * 0.32}" width="${w}" height="${h * 0.36}" fill="${label}"/>
    ${tag(cx, y + h * 0.5 + fs * 0.35, text, w - 8, fs, ink)}
    <path d="M${x + 8 * scale} ${y + 10 * scale} V${y + h - 10 * scale}" stroke="#fff" stroke-opacity=".3" stroke-width="${5 * scale}" stroke-linecap="round"/>`;
}

function jug(body, label, ink, text) {
  return `
    <rect x="88" y="22" width="24" height="14" rx="4" fill="${label}"/>
    <path d="M82 36 h36 l18 22 V168 a10 10 0 0 1 -10 10 H74 a10 10 0 0 1 -10 -10 V58 z" fill="${body}"/>
    <path d="M120 52 h14 a8 8 0 0 1 8 8 v26 a8 8 0 0 1 -8 8 h-6" fill="none" stroke="${body}" stroke-width="9"/>
    <rect x="64" y="96" width="72" height="48" fill="${label}"/>
    ${tag(100, 126, text, 64, 16, ink)}
    <path d="M74 66 V160" stroke="#fff" stroke-opacity=".45" stroke-width="6" stroke-linecap="round"/>`;
}

function carton(body, label, ink, text) {
  return `
    <path d="M66 52 L100 30 L134 52 Z" fill="${label}"/>
    <rect x="66" y="52" width="68" height="126" rx="4" fill="${body}"/>
    <rect x="66" y="52" width="68" height="10" fill="#000" fill-opacity=".12"/>
    <circle cx="100" cy="94" r="18" fill="#fff" fill-opacity=".35"/>
    <rect x="66" y="122" width="68" height="34" fill="${label}"/>
    ${tag(100, 145, text, 60, 15, ink)}
    <rect x="120" y="22" width="5" height="26" rx="2" fill="#fff" stroke="#cbd5e1"/>`;
}

function chips(body, label, ink, text) {
  const fs = 18;
  return `
    <path d="M56 40 l6 -8 l6 8 l6 -8 l6 8 l6 -8 l6 8 l6 -8 l6 8 l6 -8 l6 8 l6 -8 l6 8 l6 -8 l6 8 L148 172 l-6 8 l-6 -8 l-6 8 l-6 -8 l-6 8 l-6 -8 l-6 8 l-6 -8 l-6 8 l-6 -8 l-6 8 l-6 -8 l-6 8 l-6 -8 Z" fill="${body}"/>
    <ellipse cx="100" cy="98" rx="38" ry="24" fill="${label}"/>
    ${tag(100, 98 + fs * 0.35, text, 66, fs, ink, 900)}
    <circle cx="86" cy="142" r="11" fill="#fde68a" stroke="#d97706" stroke-width="2"/>
    <circle cx="108" cy="146" r="9" fill="#fde68a" stroke="#d97706" stroke-width="2"/>`;
}

function sack(body, label, ink, text) {
  const fs = 16;
  return `
    <path d="M70 40 Q100 30 130 40 L142 168 Q100 184 58 168 Z" fill="${body}" stroke="${label}" stroke-width="3"/>
    <path d="M78 40 Q100 52 122 40" fill="none" stroke="${label}" stroke-width="4"/>
    <rect x="66" y="94" width="68" height="34" rx="6" fill="${label}"/>
    ${tag(100, 111 + fs * 0.35, text, 60, fs, ink)}`;
}

function cups(body, label) {
  const cup = (y) => `<path d="M70 ${y} h60 l-8 78 h-44 z" fill="${body}" stroke="${label}" stroke-width="3"/>`;
  return `${cup(86)}${cup(70)}${cup(54)}
    <rect x="66" y="48" width="68" height="8" rx="3" fill="${label}"/>
    <rect x="82" y="104" width="36" height="22" rx="4" fill="#2563eb"/>
    ${tag(100, 120, 'x50', 30, 13, '#fff')}`;
}

/** SVG completo para un producto. */
function productSvg(p) {
  const [body, label, ink, bg] = styleFor(p);
  const text = labelText(p);
  const kind = kindFor(p);
  const big = /\b(1\.5|2\.5|3) ?L\b/.test(p.name);
  const glass = /cerveza|pilsen|cristal|cusque|arequip|corona/i.test(`${p.name} ${p.brand}`);
  let art;
  if (kind === 'can') art = can(body, label, ink, text);
  else if (kind === 'pack') art = can(body, label, ink, '', 58, 0.7) + can(body, label, ink, '', 142, 0.7) + can(body, label, ink, text, 100, 0.85);
  else if (kind === 'jug') art = jug(body, label, ink, text);
  else if (kind === 'carton') art = carton(body, label, ink, text);
  else if (kind === 'chips') art = chips(body, label, ink, text);
  else if (kind === 'sack') art = sack(body, label, ink, text);
  else if (kind === 'cups') art = cups(body, label);
  else art = bottle(body, label, ink, text, { big, glass });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-60 0 320 200" font-family="Inter, 'Segoe UI', Arial, sans-serif">
  <defs><radialGradient id="bg" cx="50%" cy="40%" r="62%"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="${bg}"/></radialGradient></defs>
  <rect x="-60" width="320" height="200" fill="url(#bg)"/>
  <ellipse cx="100" cy="182" rx="52" ry="7" fill="#0f172a" fill-opacity=".10"/>
  ${art}
</svg>`;
}

/** Data URL lista para guardar en products.image. */
function productArtDataUrl(p) {
  return `data:image/svg+xml;base64,${Buffer.from(productSvg(p)).toString('base64')}`;
}

module.exports = { productSvg, productArtDataUrl };
