/* Grocery ERP front-end (vanilla JS) */
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const money = n => { n = Number(n || 0); return (n < -0.004 ? '−₹' : '₹') + Math.abs(n).toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2}); };
const qtyf = n => Number(Number(n || 0).toFixed(3)).toString();
const r2 = n => Math.round((Number(n) + 1e-9) * 100) / 100;
const todayStr = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const monthStart = () => todayStr().slice(0, 8) + '01';
const main = $('#main');
const N = n => document.querySelector('#main [name="' + n + '"]');
let ME = {}, CFG = {}, WH = [];
const defWid = () => (WH.find(w => w.is_default) || WH[0] || {}).id;
const whOpts = () => WH.map(w => [w.id, w.name]);
/* godown picker: a real select when there are several godowns, otherwise a hidden field */
const whField = (name, label, val, cls = '') => WH.length > 1 ? sel(name, label, whOpts(), val || defWid(), cls) : `<input type="hidden" name="${name}" value="${val || defWid() || ''}">`;
const reloadWH = async () => { WH = await api('GET', '/api/warehouses'); };
const daysLeft = e => e ? Math.round((new Date(e + 'T00:00') - new Date(todayStr() + 'T00:00')) / 864e5) : null;
const expPill = e => { const d = daysLeft(e); if (d === null) return '<span class="mute">—</span>'; return `<span class="pill nc ${d < 0 ? 'x' : d <= 30 ? 'o' : 'n'}" title="${esc(e)}">${d < 0 ? 'Expired' : d === 0 ? 'Today' : esc(e) + ' · ' + d + 'd'}</span>`; };
const ICONS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  pos: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
  sales: '<path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1Z"/><path d="M8 7h8M8 11h8M8 15h5"/>',
  register: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2"/><path d="M6 12h.01M18 12h.01"/>',
  products: '<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5M12 22V12M7.5 4.27l9 5.15"/>',
  stock: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5"/><path d="m2 12 10 5 10-5"/>',
  purchases: '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2M15 18H9M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>',
  customers: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  suppliers: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4M8 6h.01M12 6h.01M16 6h.01M8 10h.01M12 10h.01M16 10h.01M8 14h.01M12 14h.01M16 14h.01"/>',
  expenses: '<path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>',
  reports: '<path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/>',
  users: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  activity: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
  settings: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5M21 12H9"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2m-7.07-14.07 1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  plus: '<path d="M5 12h14M12 5v14"/>', minus: '<path d="M5 12h14"/>', x: '<path d="M18 6 6 18M6 6l12 12"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  trend: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4M12 17h.01"/>',
  inbox: '<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>',
  basket: '<path d="m15 11-1 9M19 11l-4-7M2 11h20M3.5 11l1.6 7.4a2 2 0 0 0 2 1.6h9.8a2 2 0 0 0 2-1.6l1.7-7.4M4.5 15.5h15M5 11l4-7M9 11l1 9"/>',
  shops: '<path d="M2 7l1.6-3.2A2 2 0 0 1 5.4 3h13.2a2 2 0 0 1 1.8 1.1L22 7"/><path d="M4 11v9a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-9"/><path d="M2 7h20v1a3 3 0 0 1-6 0 3 3 0 0 1-4 0 3 3 0 0 1-4 0 3 3 0 0 1-6 0Z"/><path d="M10 21v-5h4v5"/>',
  paudit: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
  paccount: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  godowns: '<path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"/><path d="M6 18h12M6 14h12"/><rect x="6" y="10" width="12" height="12"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
  globe: '<circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/>',
  left: '<path d="m15 18-6-6 6-6"/>', right: '<path d="m9 18 6-6-6-6"/>', down: '<path d="m6 9 6 6 6-6"/>', check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  arrup: '<path d="M7 17 17 7M8 7h9v9"/>', arrdown: '<path d="m7 7 10 10M17 8v9H8"/>', table: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M10 4v16"/>',
  wallet: '<path d="M20 7H5a2 2 0 0 1 0-4h13v4"/><path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1V8a1 1 0 0 0-1-1"/><circle cx="16.5" cy="14" r="1.2"/>',
  orders: '<rect x="5" y="4" width="14" height="18" rx="2"/><path d="M9 4a3 3 0 0 1 6 0v1H9zM9 11h6M9 15h4"/>', categories: '<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4Z"/><circle cx="7.5" cy="7.5" r=".8" fill="currentColor"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a2 2 0 0 0 3.4 0"/>', panel: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16"/>',
  boxx: '<path d="M21 8v8a2 2 0 0 1-1 1.7l-7 4a2 2 0 0 1-2 0l-7-4A2 2 0 0 1 3 16V8a2 2 0 0 1 1-1.7l7-4a2 2 0 0 1 2 0l7 4A2 2 0 0 1 21 8Z"/><path d="m9.5 9.5 5 5M14.5 9.5l-5 5"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', whatsapp: '<path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/>',
};
const ic = (n, s = 18) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;
const RANK = {cashier: 1, manager: 2, admin: 3};
const can = r => (RANK[ME.role] || 0) >= RANK[r];

let ROUTE_SEQ = 0;  // bumped on every page change; GET responses for an old page are dropped
async function api(method, url, body) {
  const seq = ROUTE_SEQ;
  progress.start();
  let r, data = {};
  try {
    r = await fetch(url, {method, headers: {'Content-Type': 'application/json'}, body: body ? JSON.stringify(body) : undefined});
    try { data = await r.json(); } catch (e) {}
  } finally { progress.done(); }
  if (r.status === 401 && url !== '/api/login') { showLogin(); throw new Error('Please sign in'); }
  if (!r.ok) throw new Error(data.error || (r.status >= 502 ? 'Server is not responding right now, please try again in a minute' : 'Error ' + r.status));
  if (method === 'GET' && seq !== ROUTE_SEQ) throw new Error('stale');
  return data;
}
function toast(msg, err) {
  if (msg === 'stale') return;
  const d = document.createElement('div');
  if (err) d.className = 'e';
  d.innerHTML = ic(err ? 'alert' : 'check', 19) + `<span>${esc(msg)}</span>`;
  $('#toast').appendChild(d);
  setTimeout(() => { d.classList.add('bye'); setTimeout(() => d.remove(), 190); }, err ? 5000 : 2800);
}
window.addEventListener('unhandledrejection', e => {  // dropped responses of an old page are expected; show anything else
  const m = e.reason && e.reason.message;
  if (m === 'stale') e.preventDefault(); else if (m && m !== 'Please sign in') toast(m, true);
});
const guard = fn => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message, true); } };
const waLink = (phone, text) => { let p = String(phone || '').replace(/\D/g, ''); if (p.length === 10) p = '91' + p; return `https://wa.me/${p}?text=${encodeURIComponent(text)}`; };
const openWin = u => window.open(u, '_blank');

/* ---------- modal & form helpers ---------- */
function modal(title, body, onSave, opts = {}) {
  const ov = document.createElement('div');
  ov.className = 'ov';
  ov.innerHTML = `<form class="modal ${opts.wide ? 'w' : ''} ${opts.cls || ''}" role="dialog" aria-modal="true" aria-label="${esc(title)}" novalidate><div class="mh"><h3>${esc(title)}</h3><button type="button" class="iconbtn" data-close aria-label="Close">${ic('x')}</button></div>
    <div class="mb">${body}<div class="err"></div></div>
    <div class="acts">${opts.extra || ''}<button type="button" class="btn" data-x>${onSave ? 'Cancel' : 'Close'}</button>${onSave ? `<button class="btn p ${opts.danger ? 'danger' : ''}">${opts.label || 'Save'}</button>` : ''}</div></form>`;
  const back = document.activeElement;
  document.body.appendChild(ov);
  const form = ov.querySelector('form');
  const close = () => {
    if (ov.classList.contains('closing')) return;
    ov.classList.add('closing'); setTimeout(() => ov.remove(), 170);
    if (back && back.isConnected && back !== document.body) back.focus({preventScroll: true});
    if (opts.onClose) opts.onClose();
  };
  form.querySelector('[data-x]').onclick = close;
  form.querySelector('[data-close]').onclick = close;
  ov.addEventListener('keydown', e => {
    if (e.key === 'Escape') { e.stopPropagation(); return close(); }
    if (e.key !== 'Tab') return;  // keep the keyboard inside the dialog
    const f = [...form.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,summary')].filter(x => !x.disabled && x.offsetParent);
    const a = f[0], z = f[f.length - 1];
    if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
  });
  form.onsubmit = async e => {
    e.preventDefault();
    if (!onSave) return close();
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const btn = form.querySelector('.btn.p');
    btn.disabled = true; btn.classList.add('wait');
    try {
      const fd = {};
      new FormData(form).forEach((v, k) => { fd[k] = v; });
      await onSave(fd, form);
      close();
    } catch (er) { form.querySelector('.err').textContent = er.message; btn.disabled = false; btn.classList.remove('wait'); }
  };
  const first = form.querySelector('input:not([type=hidden]):not([type=checkbox]),select');
  if (first && !opts.nofocus) first.focus(); else (form.querySelector('.acts .btn.p') || form.querySelector('[data-x]')).focus({preventScroll: true});
  return {close, form};
}
/* styled yes / no question; resolves to true or false */
function ask(title, text = '', opts = {}) {
  return new Promise(res => {
    let yes = false;
    const m = modal(title, `<p style="margin:0">${esc(text)}</p>`, async () => { yes = true; }, {cls: 'ask', label: opts.label || 'Yes', danger: opts.danger, nofocus: true, onClose: () => res(yes)});
    m.form.querySelector('h3').insertAdjacentHTML('afterbegin', `<span class="qic ${opts.danger ? 'danger' : ''}">${ic(opts.icon || (opts.danger ? 'alert' : 'help'), 22)}</span>`);
  });
}
const fld = (name, label, val = '', type = 'text', extra = '', cls = '') =>
  `<div class="${cls}"><label>${label}</label><input name="${name}" type="${type}" value="${esc(val)}" ${extra}></div>`;
const sel = (name, label, opts, val, cls = '') =>
  `<div class="${cls}">${label ? `<label>${label}</label>` : ''}<select name="${name}">${opts.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}</select></div>`;
const more = items => `<details class="more"><summary class="btn sm" aria-label="More actions" title="More actions">•••</summary><div class="pop">${items}</div></details>`;
document.addEventListener('toggle', e => {  // position the menu (fixed, so table scroll areas don't clip it) and keep one open
  const d = e.target; if (!d.matches || !d.matches('details.more')) return;
  if (d.closest('td')) d.closest('td').classList.toggle('lift', d.open);  // above the pinned action cells of other rows
  if (!d.open) return;
  document.querySelectorAll('details.more[open]').forEach(x => { if (x !== d) x.open = false; });
  const r = d.querySelector('summary').getBoundingClientRect(), pop = d.querySelector('.pop');
  pop.style.top = Math.min(r.bottom + 4, innerHeight - pop.offsetHeight - 8) + 'px'; pop.style.left = Math.max(8, r.right - pop.offsetWidth) + 'px';
}, true);
document.addEventListener('click', e => { document.querySelectorAll('details.more[open]').forEach(d => { if (!d.contains(e.target) || e.target.closest('.pop button, .pop a')) d.open = false; }); });
addEventListener('scroll', () => document.querySelectorAll('details.more[open]').forEach(d => d.open = false), true);
const table = (cols, body, empty = 'Nothing here yet.') => `<table><tr>${cols.map(c => { const [t, cl] = Array.isArray(c) ? c : [c, '']; return `<th class="${cl}">${t}</th>`; }).join('')}</tr>${body}</table>` + (body ? '' : `<div class="empty">${ic('inbox', 30)}<p>${empty}</p><button type="button" class="btn p empty-add" hidden onclick="clickAdd()"></button></div>`);
function tabs(el, list, active) {
  el.innerHTML = `<div class="tabs">${list.map(([k, t]) => `<button class="tab" data-t="${k}">${t}</button>`).join('')}</div><div class="tabbody"></div>`;
  const go = k => { el.querySelectorAll('.tab').forEach(b => b.classList.toggle('on', b.dataset.t === k)); const t = list.find(x => x[0] === k); guard(() => t[2](el.querySelector('.tabbody')))(); };
  el.querySelectorAll('.tab').forEach(b => b.onclick = () => go(b.dataset.t));
  go(active || list[0][0]);
}
function downloadCSV(name, rowsArr) {
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const csv = '﻿' + rowsArr.map(r => r.map(q).join(',')).join('\n');
  if (window.AndroidApp) {  // Android app: blob downloads are not supported by the WebView, hand the file to the app
    AndroidApp.saveFile(btoa(unescape(encodeURIComponent(csv))), name, 'text/csv'); return;
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv'})); a.download = name; a.click();
}
function parseCSV(text) {
  const out = []; let row = [], cur = '', q = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); out.push(row); row = []; cur = ''; }
    else cur += ch;
  }
  if (cur || row.length) { row.push(cur); out.push(row); }
  return out.filter(r => r.some(c => c.trim()));
}
function printHTML(title, html) {
  const doc = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:Arial,sans-serif;font-size:13px;margin:16px}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #ccc;padding:4px 6px;text-align:left}.r{text-align:right}h2,p{margin:4px 0}</style></head><body><h2>${esc(CFG.shop_name || '')}</h2><p>${esc(title)}</p>${html}<script>window.AndroidApp?AndroidApp.print():window.print()<\/script></body></html>`;
  if (window.AndroidApp) {  // app has a single window: show the printable page here, with a way back
    document.open(); document.write(doc.replace('<body>', '<body><p class="np"><button onclick="location.reload()" style="padding:10px 16px;font-size:15px">&larr; Back to app</button></p><style>@media print{.np{display:none}}</style>')); document.close(); return;
  }
  const w = window.open('', '_blank');
  w.document.write(doc);
  w.document.close();
}
/* product picker: <input list> with name/SKU/barcode matching */
const pLabel = p => `${p.name} · ${p.sku}`;
function productPicker(prods, cls, val) {
  return `<input class="${cls}" list="dl-prods" placeholder="Type product name / SKU" value="${esc(val ? pLabel(val) : '')}">`;
}
function prodDatalist(prods) { return `<datalist id="dl-prods">${prods.map(p => `<option value="${esc(pLabel(p))}">`).join('')}</datalist>`; }
const findProd = (prods, label) => { const v = label.trim().toLowerCase(); return prods.find(p => pLabel(p).toLowerCase() === v) || prods.find(p => p.barcode && p.barcode.toLowerCase() === v) || prods.find(p => p.sku.toLowerCase() === v); };

/* ---------- auth / shell ---------- */
const PAGES = [
  ['Overview'], ['dashboard', 'Dashboard', 'manager'], ['reports', 'Reports & Analytics', 'manager'],
  ['Sell'], ['pos', 'Billing & Invoices', 'cashier'], ['sales', 'Sales & Returns', 'cashier'], ['orders', 'Orders', 'manager'], ['register', 'Cash Box', 'cashier'],
  ['Stock'], ['products', 'Products', 'manager'], ['categories', 'Categories', 'manager'], ['stock', 'Inventory', 'manager'], ['purchases', 'Purchases', 'manager'], ['godowns', 'Godowns', 'manager', 'adv'],
  ['People'], ['customers', 'Customers', 'cashier'], ['suppliers', 'Suppliers', 'manager'], ['users', 'Employees', 'admin'],
  ['Shop'], ['expenses', 'Expenses', 'manager'], ['settings', 'Settings', 'cashier'], ['help', 'Help', 'cashier'], ['activity', 'History', 'admin', 'adv'],
];
const ADV = () => CFG.simple_mode === '0';  // extra features (godowns, batches, supplier orders, more reports)
const PLATFORM_PAGES = [['Platform'], ['shops', 'Shops'], ['paudit', 'History'], ['paccount', 'My account'], ['help', 'Help']];
const visiblePages = () => ME.platform ? PLATFORM_PAGES : PAGES.filter(p => p.length === 1 || (can(p[2]) && (p[3] !== 'adv' || ADV())));

const lsGet = k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
function setLoginMode(plat) {
  $('#login').classList.toggle('plat', plat);
  $('#lul').textContent = plat ? 'Email' : 'Username';
  $('#loginForm h2').textContent = plat ? 'Platform admin' : 'Welcome back';
  $('#loginForm .mute').textContent = plat ? 'Manage all shops on this platform' : 'Sign in to your store account';
  document.querySelectorAll('.ltabs button').forEach(b => b.classList.toggle('on', (b.dataset.mode === 'platform') === plat));
  $('#lu').placeholder = plat ? 'you@example.com' : 'e.g. ravi';
}
document.querySelectorAll('.ltabs button').forEach(b => b.onclick = () => { const plat = b.dataset.mode === 'platform'; setLoginMode(plat); lsSet('login_mode', plat ? 'platform' : ''); $('#le').textContent = ''; (plat ? $('#lu') : ($('#ls').value ? $('#lu') : $('#ls'))).focus(); });
document.querySelectorAll('.lsw [data-l]').forEach(b => { b.classList.toggle('on', b.dataset.l === LANG.get()); b.onclick = () => LANG.set(b.dataset.l); });
const roleLabel = r => ({admin: 'Owner', manager: 'Manager', cashier: 'Cashier', platform: 'App owner'})[r] || r;
$('#lpeye').onclick = () => { const i = $('#lp'); i.type = i.type === 'password' ? 'text' : 'password'; $('#lpeye').style.color = i.type === 'text' ? 'var(--brand)' : ''; i.focus(); };
async function signOut() {
  try { await api('POST', '/api/logout'); } catch (e) {}
  document.querySelectorAll('.ov').forEach(o => o.remove());
  document.body.classList.remove('nav-open');
  history.replaceState(null, '', location.pathname + location.search);
  $('#lp').value = '';
  showLogin();
}
function showLogin() {
  bootDone(); LAST_PAGE = null; if ($('#fab')) $('#fab').remove();
  $('#app').style.display = 'none'; $('#login').style.display = 'flex';
  const code = (new URLSearchParams(location.search).get('shop') || lsGet('shop_code')).toLowerCase();
  if (code) $('#ls').value = code;
  setLoginMode(lsGet('login_mode') === 'platform');
  ($('#login').classList.contains('plat') || $('#ls').value ? ($('#lu').value ? $('#lp') : $('#lu')) : $('#ls')).focus();
}
$('#platLink').onclick = e => { e.preventDefault(); const plat = !$('#login').classList.contains('plat'); setLoginMode(plat); lsSet('login_mode', plat ? 'platform' : ''); (plat ? $('#lu') : $('#ls')).focus(); };
$('#loginForm').onsubmit = async e => {
  e.preventDefault();
  const btn = $('#lbtn'), slow = setTimeout(() => { $('#le').textContent = 'Waking up the server, this can take up to a minute…'; }, 4000);
  btn.disabled = true; btn.textContent = 'Signing in…'; $('#le').textContent = '';
  try {
    const plat = $('#login').classList.contains('plat'), shop = plat ? '' : $('#ls').value.trim().toLowerCase();
    if (!plat && !shop) throw new Error('Enter your shop code');
    const res = await api('POST', '/api/login', {shop, username: $('#lu').value.trim(), password: $('#lp').value});
    if (res.shop) { lsSet('shop_code', res.shop); $('#ls').value = res.shop; }
    $('#le').textContent = ''; $('#lp').value = '';
    start();
  } catch (er) { $('#le').textContent = er.message; }
  finally { clearTimeout(slow); btn.disabled = false; btn.textContent = 'Sign in'; }
};
async function start() {
  ME = await api('GET', '/api/me');
  if (ME.platform) { CFG = {shop_name: 'Platform console'}; WH = []; }
  else [CFG, WH] = await Promise.all([api('GET', '/api/settings'), api('GET', '/api/warehouses')]);
  $('#login').style.display = 'none'; $('#app').style.display = 'flex'; bootDone();
  const vp = visiblePages().filter((p, i, a) => p.length > 1 || (a[i + 1] && a[i + 1].length > 1));
  const who = ME.name || ME.user;
  const initials = who.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  $('#nav').innerHTML = `<div class="brand"><div class="logo">${ic('basket', 22)}</div><div><b>${esc(CFG.shop_name || 'Grocery ERP')}</b><span>${ME.platform ? 'Grocery ERP · all shops' : 'Shop code: ' + esc((ME.shop || {}).code || '')}</span></div></div>
    <nav class="menu">${vp.map(p => p.length === 1 ? `<div class="sec">${p[0]}</div>` : `<a data-p="${p[0]}" href="#${p[0]}">${ic(p[0])}<span>${p[1]}</span></a>`).join('')}</nav>
    <div class="me"><div class="av">${esc(initials)}</div><div><b>${esc(who)}</b><span>${roleLabel(ME.role)}</span></div><button id="logout" title="Sign out" aria-label="Sign out">${ic('logout')}</button></div>`;
  $('#logout').onclick = signOut;
  glide($('#nav .menu'));
  $('#menuBtn').innerHTML = ic('panel', 20);
  $('#menuBtn').onclick = () => {
    if (matchMedia('(max-width: 960px)').matches) return document.body.classList.toggle('nav-open');
    store.set('nav', document.body.classList.toggle('nav-collapsed') ? 'small' : '');
  };
  document.body.classList.toggle('nav-collapsed', store.get('nav') === 'small');
  $('#scrim').onclick = () => document.body.classList.remove('nav-open');
  route();
}
/* start-up screen */
function bootDone() { const b = $('#boot'); if (b && !b.classList.contains('gone')) { b.classList.add('gone'); setTimeout(() => b.remove(), 400); } }
let LAST_PAGE = null;
async function route() {
  ROUTE_SEQ++;
  const p = (location.hash || '').slice(1);
  const ok = visiblePages().filter(x => x.length > 1);
  const page = ok.find(x => x[0] === p) ? p : (ME.platform ? 'shops' : can('manager') ? 'dashboard' : 'pos');
  document.querySelectorAll('nav a[data-p]').forEach(a => { const on = a.dataset.p === page; a.classList.toggle('on', on); if (on) { a.setAttribute('aria-current', 'page'); const m = a.parentNode; if (a.offsetTop < m.scrollTop || a.offsetTop + 40 > m.scrollTop + m.clientHeight) m.scrollTop = a.offsetTop - 80; } else a.removeAttribute('aria-current'); });
  document.body.classList.remove('nav-open');
  document.querySelectorAll('.ov').forEach(o => o.remove());
  ADD_BTN = null; const oldFab = $('#fab'); if (oldFab) oldFab.remove();
  topbar(page);
  bottomNav(page);
  const seq = ROUTE_SEQ, fresh = page !== LAST_PAGE; LAST_PAGE = page;
  main.dataset.busy = '1'; main.classList.remove('pg-in', 'refreshing');
  if (fresh) { window.scrollTo({top: 0, behavior: 'instant'}); main.innerHTML = skeleton(page); void main.offsetWidth; main.classList.add('pg-in'); } else main.classList.add('refreshing');
  try { await PAGE[page](); decorateHead(page); } catch (e) {
    if (e.message !== 'Please sign in' && e.message !== 'stale' && seq === ROUTE_SEQ) { main.innerHTML = `<div class="card"><div class="empty">${ic('alert', 28)}<p><b>This page could not be loaded.</b><br>${esc(e.message)}</p><button type="button" class="btn p" id="retry">Try again</button></div></div>`; $('#retry').onclick = () => { LAST_PAGE = null; route(); }; }
  }
  if (seq !== ROUTE_SEQ) return;
  main.classList.remove('refreshing'); delete main.dataset.busy;
  setTimeout(() => { if (seq === ROUTE_SEQ) main.classList.remove('pg-in'); }, 900);
  loadAlerts();
}
window.addEventListener('hashchange', route);
document.addEventListener('click', e => { ['#pmenu', '#npanel'].forEach(k => { const m = $(k); if (m && !e.target.closest(k)) closeMenu(m); }); });
document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; const m = document.querySelector('.pmenu.open'); if (m) { closeMenu(m); m.previousElementSibling.focus(); } document.body.classList.remove('nav-open'); });
const closeMenu = m => { m.classList.remove('open'); if (m.previousElementSibling) m.previousElementSibling.setAttribute('aria-expanded', 'false'); };
const openMenu = (btn, m) => { const was = m.classList.contains('open'); document.querySelectorAll('.pmenu.open').forEach(closeMenu); if (!was) { m.classList.add('open'); btn.setAttribute('aria-expanded', 'true'); } };
/* ---------- notifications: built from the shop's live stock, orders and cash box ---------- */
let ALERTS = {at: 0, list: []};
async function loadAlerts(force) {
  if (ME.platform || !can('manager') || (!force && Date.now() - ALERTS.at < 60000)) return drawAlerts();
  ALERTS.at = Date.now();
  let d; try { d = await api('GET', '/api/dashboard'); } catch (e) { ALERTS.at = 0; return; }
  const t = d.last14[d.last14.length - 1].date, l = [], names = a => a.slice(0, 3).map(x => x.name).join(', ') + (a.length > 3 ? '…' : '');
  const out = d.low_stock.filter(p => p.stock <= 0), gone = d.expiring.filter(x => x.expiry < t), soon = d.expiring.filter(x => x.expiry >= t && ddays(t, x.expiry) <= 8);
  if (out.length) l.push(['x', 'boxx', 'Out of stock', names(out), () => goDo('products', () => stockFilter('out'))]);
  if (gone.length) l.push(['x', 'alert', 'Expired stock', names(gone), () => { location.hash = '#stock'; }]);
  if (d.low_stock_count > out.length) l.push(['', 'products', 'Running low', names(d.low_stock.filter(p => p.stock > 0)) || d.low_stock_count + ' products', () => goDo('products', () => stockFilter('low'))]);
  if (soon.length) l.push(['', 'calendar', 'Expiring within a week', names(soon), () => { location.hash = '#stock'; }]);
  if (!d.register) l.push(['', 'register', 'Cash box is not started', 'Count the cash before the first bill', () => { location.hash = '#register'; }]);
  if (d.open_pos) l.push(['g', 'orders', 'Supplier orders on the way', `${d.open_pos} waiting for delivery`, () => { location.hash = '#orders'; }]);
  ALERTS.list = l; drawAlerts();
}
function drawAlerts() {
  const b = $('#bell'), p = $('#npanel'); if (!b) return;
  const n = ALERTS.list.length;
  b.innerHTML = ic('bell', 20) + (n ? `<span class="dot">${n}</span>` : '');
  p.innerHTML = `<div class="nh"><span>Needs attention</span></div><div class="nl">${ALERTS.list.map((a, i) => `<button type="button" data-i="${i}"><span class="nic ${a[0]}">${ic(a[1], 18)}</span><span><b>${esc(a[2])}</b><small>${esc(a[3])}</small></span></button>`).join('') || `<div class="empty">${ic('check', 26)}<p>Nothing needs your attention</p></div>`}</div>`;
  p.querySelectorAll('[data-i]').forEach(x => x.onclick = () => { closeMenu(p); ALERTS.list[x.dataset.i][4](); });
}
const PAGE_INFO = {
  shops: 'Add shops, stop or allow their access, and keep backups. Every shop has its own separate data.', paudit: 'Everything done here, with date and time.', paccount: 'Change your password.',
  dashboard: "Today's sales, udhaar and stock - all in one place.", pos: 'Tap items or scan barcodes, then save the bill.', sales: 'See old bills, print them, or take back returned items.',
  register: 'Count the cash in the morning and again at night.', products: 'All the items you sell, with price and stock.',
  stock: 'How much of each item you have. Fix wrong counts here.', godowns: 'Your shops and storerooms, and the stock in each.', purchases: 'Add stock when it comes from your supplier.',
  customers: 'Your customers, their udhaar and payments.', suppliers: 'The people you buy from and how much you owe them.',
  orders: 'Orders you gave to suppliers, and bills kept on hold.', categories: 'Group your products and see how each group sells.',
  expenses: 'Rent, salary, electricity and other shop costs.', reports: 'Sales, profit and GST - pick a report and dates.',
  users: 'Add staff and decide what they can do.', activity: 'Who did what, and when.', settings: 'Shop name, bill settings, language and password.',
  help: 'Simple steps for everyday work.',
};
const theme = () => document.documentElement.dataset.theme || 'light';
function topbar(page) {
  const sec = (() => { let s = ''; for (const p of visiblePages()) { if (p.length === 1) s = p[0]; else if (p[0] === page) return s; } return ''; })();
  const title = (visiblePages().find(p => p[0] === page) || [])[1] || '';
  $('#crumbs').innerHTML = `<span>${esc(sec)}</span><span>/</span><b>${esc(title)}</b>`;
  document.title = title + ' | ' + (CFG.shop_name || 'Grocery ERP');
  const d = new Date().toLocaleDateString('en-IN', {weekday: 'short', day: 'numeric', month: 'short'});
  const who = ME.name || ME.user || '';
  const ini = who.split(/\s+/).map(w => w[0] || '').join('').slice(0, 2).toUpperCase();
  $('#tbRight').innerHTML = `<span class="datechip">${d}</span><a class="iconbtn" href="#help" title="Help"  aria-label="Help">${ic('help', 20)}</a><button class="iconbtn" id="themeBtn" title="Toggle dark mode" aria-label="Toggle dark mode">${ic(theme() === 'dark' ? 'sun' : 'moon', 20)}</button>` +
    (!ME.platform && can('manager') ? `<button class="iconbtn" id="bell" title="Notifications" aria-label="Notifications" aria-haspopup="true" aria-expanded="false">${ic('bell', 20)}</button><div class="pmenu" id="npanel"></div>` : '') +
    (page !== 'pos' && !ME.platform ? `<a class="btn p" href="#pos">${ic('plus', 16)}<span class="lbl">New bill</span></a>` : '') +
    `<button class="avbtn" id="avBtn" aria-haspopup="true" aria-label="Account menu"><span class="av">${esc(ini)}</span><span class="nm">${esc(who.split(' ')[0])}</span></button>
    <div class="pmenu" id="pmenu"><div class="who"><b>${esc(who)}</b><span>${ME.platform ? 'App owner · ' + esc(ME.user) : roleLabel(ME.role) + ' · ' + esc((ME.shop || {}).code || '')}</span></div>
      <a href="#${ME.platform ? 'paccount' : 'settings'}">${ic('paccount', 16)} ${ME.platform ? 'My account & password' : 'Settings & password'}</a>
      <button id="pmLang">${ic('globe', 16)} ${LANG.get() === 'hi' ? 'English' : 'हिंदी में देखें'}</button>
      <button id="pmTheme">${ic(theme() === 'dark' ? 'sun' : 'moon', 16)} ${theme() === 'dark' ? 'Light' : 'Dark'} mode</button>
      <button class="d" id="pmOut">${ic('logout', 16)} Sign out</button></div>`;
  $('#avBtn').onclick = e => { e.stopPropagation(); openMenu($('#avBtn'), $('#pmenu')); };
  if ($('#bell')) { $('#bell').onclick = e => { e.stopPropagation(); openMenu($('#bell'), $('#npanel')); if (Date.now() - ALERTS.at > 5000) loadAlerts(true); }; drawAlerts(); }
  $('#pmOut').onclick = signOut;
  $('#pmLang').onclick = () => LANG.set(LANG.get() === 'hi' ? 'en' : 'hi');
  $('#pmTheme').onclick = () => $('#themeBtn').click();
  $('#themeBtn').onclick = () => { const t = theme() === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('theme', t); } catch (e) {} topbar(page); };
}
const BNAV_ICON = {dashboard: 'dashboard', pos: 'pos', sales: 'sales', products: 'products', customers: 'customers', register: 'register', shops: 'shops', paudit: 'paudit', paccount: 'paccount'};
/* open a page, then do something on it (e.g. open its form) */
window.goDo = async (page, fn) => {
  if (location.hash !== '#' + page) { main.dataset.busy = '1'; location.hash = '#' + page; }
  for (let i = 0; i < 600 && main.dataset.busy; i++) await new Promise(r => setTimeout(r, 50));
  if (LAST_PAGE === page) guard(fn)();
};
function bottomNav(page) {
  const keys = ME.platform ? ['shops', 'paudit', 'paccount'] : can('manager') ? ['dashboard', 'pos', 'sales', 'products'] : ['pos', 'sales', 'customers', 'register'];
  const label = k => ({dashboard: 'Dashboard', pos: 'New Bill', sales: 'Sales', products: 'Products', customers: 'Customers', register: 'Cash Box', shops: 'Shops', paudit: 'History', paccount: 'Account'}[k]);
  $('#bnav').innerHTML = keys.map(k => `<a href="#${k}" class="${k === page ? 'on' : ''}">${ic(BNAV_ICON[k], 20)}<span>${label(k)}</span></a>`).join('') +
    (ME.platform ? '' : `<button type="button" id="bnMore">${ic('dashboard', 20).replace(ICONS.dashboard, '<path d="M4 7h16M4 12h16M4 17h16"/>')}<span>More</span></button>`);
  if ($('#bnMore')) $('#bnMore').onclick = () => document.body.classList.add('nav-open');
}
/* the page's main "+ Add ..." action: shown in the header, in empty lists and as a floating button on phones */
let ADD_BTN = null;
window.clickAdd = () => ADD_BTN && ADD_BTN.click();
function fillEmptyAdd() {
  if (!ADD_BTN) return;
  main.querySelectorAll('.empty-add[hidden]').forEach(b => { if (b.closest('.modal')) return; b.innerHTML = ADD_BTN.innerHTML; b.hidden = false; });
}
new MutationObserver(() => { if (main.dataset.busy && LAST_PAGE) decorateHead(LAST_PAGE); fillEmptyAdd(); }).observe(main, {childList: true, subtree: true});
function decorateHead(page) {
  const h = main.querySelector(':scope > h2:first-child');
  if (!h) return;
  const ph = document.createElement('div'); ph.className = 'ph';
  ph.innerHTML = `<div><h1>${h.innerHTML}</h1><p>${esc(PAGE_INFO[page] || '')}</p></div>`;
  const row = h.nextElementSibling;
  h.replaceWith(ph);
  if (row && row.classList.contains('row')) {
    const acts = [...row.children].filter(el => el.matches('.btn.p') && /^\+/.test(el.textContent.trim()));
    if (acts.length) { const box = document.createElement('div'); box.className = 'acts'; box.style.margin = 0; acts.forEach(el => { el.innerHTML = ic('plus', 16) + `<span>${esc(el.textContent.trim().replace(/^\+\s*/, ''))}</span>`; box.appendChild(el); }); ph.appendChild(box);
      ADD_BTN = acts[0];
      const fab = document.createElement('button'); fab.id = 'fab'; fab.type = 'button'; fab.innerHTML = ADD_BTN.innerHTML; fab.onclick = () => ADD_BTN.click();
      document.body.appendChild(fab);
      fillEmptyAdd();
    }
  }
}

/* ---------- stat tiles (the dashboard itself is in dashboard.js) ---------- */
const kpi = (label, value, sub, icon, tone = '', valCls = '') => `<div class="kpi ${tone}" data-tilt><div class="top"><span class="l">${label}</span><span class="kic">${ic(icon)}</span></div><div class="v ${valCls}" title="${esc(value)}">${value}</div><div class="s">${sub}</div></div>`;
const shortMoney = n => { n = Number(n || 0); const a = Math.abs(n), sg = n < 0 ? '−₹' : '₹'; return a >= 1e7 ? sg + (a / 1e7).toFixed(2) + ' Cr' : a >= 1e5 ? sg + (a / 1e5).toFixed(2) + ' L' : a >= 1e4 ? sg + (a / 1e3).toFixed(1) + 'k' : money(n); };
/* ---------- products ---------- */
const UNITS = ['pcs', 'pack', 'kg', 'g', 'l', 'ml', 'dozen', 'box', 'bottle'];
const GSTS = [0, 5, 12, 18, 28];
const PCOLS = ['sku', 'barcode', 'name', 'brand', 'category', 'unit', 'mrp', 'cost', 'price', 'gst', 'hsn', 'reorder', 'expiry', 'stock'];
let PRODUCTS = [];
async function pageProducts() {
  main.innerHTML = `<h2>Products</h2><div class="row"><input class="grow" id="pq" placeholder="Search name / SKU / barcode / category / brand"><select id="pcat" style="width:auto"><option value="">All categories</option></select><select id="plow" style="width:auto" aria-label="Stock level"><option value="">Any stock level</option><option value="low">Low stock</option><option value="out">Out of stock</option></select>
    <button class="btn p" id="padd">+ Add product</button><button class="btn" id="pimp">Import CSV</button><button class="btn" id="pexp">Export CSV</button><button class="btn" id="plab">Print labels</button></div><div class="card tw" id="plist"></div>`;
  $('#padd').onclick = () => productForm();
  $('#pq').oninput = renderProducts; $('#pcat').onchange = renderProducts; $('#plow').onchange = renderProducts;
  $('#pexp').onclick = () => downloadCSV('products.csv', [PCOLS, ...PRODUCTS.map(p => PCOLS.map(c => p[c]))]);
  $('#pimp').onclick = importProducts;
  $('#plab').onclick = labelsForm;
  await loadProducts();
}
const loadProducts = guard(async () => {
  PRODUCTS = await api('GET', '/api/products');
  const cats = [...new Set(PRODUCTS.map(x => x.category).filter(Boolean))].sort();
  const cur = $('#pcat').value;
  $('#pcat').innerHTML = '<option value="">All categories</option>' + cats.map(c => `<option ${c === cur ? 'selected' : ''}>${esc(c)}</option>`).join('');
  renderProducts();
});
function renderProducts() {
  const q = $('#pq').value.trim().toLowerCase(), cat = $('#pcat').value, lv = $('#plow').value;
  const list = PRODUCTS.filter(p => (!cat || p.category === cat) && (!lv || (lv === 'out' ? p.stock <= 0 : p.stock > 0 && p.stock <= p.reorder)) && (!q || [p.name, p.sku, p.barcode, p.category, p.brand].join(' ').toLowerCase().includes(q)));
  $('#plist').innerHTML = table([`<input type="checkbox" id="pall">`, 'Name', 'SKU', 'Category', ['Stock', 'r'], ['Cost', 'r'], ['Price', 'r'], ['MRP', 'r'], ['Margin', 'r'], ['GST', 'r'], 'HSN', 'Expiry', ''],
    list.map(p => { const ex = p.price ? p.price / (1 + p.gst / 100) : 0; const mg = ex ? ((ex - p.cost) / ex * 100) : 0;
      return `<tr><td><input type="checkbox" class="psel" value="${p.id}"></td><td>${esc(p.name)}${p.brand ? `<br><span class="mute sm">${esc(p.brand)}</span>` : ''}</td><td class="mute opt">${esc(p.sku)}${p.barcode ? `<br><span class="sm">${esc(p.barcode)}</span>` : ''}</td><td>${esc(p.category)}</td>
    <td class="r nw ${p.stock <= p.reorder ? 'low' : ''}">${qtyf(p.stock)} ${esc(p.unit)}</td><td class="r">${money(p.cost)}</td><td class="r">${money(p.price)}</td><td class="r mute opt">${money(p.mrp)}</td><td class="r ${mg < 5 ? 'warn' : ''}">${mg.toFixed(1)}%</td><td class="r opt">${qtyf(p.gst)}%</td><td class="mute opt">${esc(p.hsn)}</td><td class="nw">${esc(p.expiry)}</td>
    <td class="r nw"><button class="btn sm" onclick="productForm(${p.id})">Edit</button> ${more(`<button onclick="adjustForm(${p.id})">Adjust stock</button><button onclick="productHistory(${p.id})">Batches & history</button><button class="d" onclick="delProduct(${p.id})">Delete product</button>`)}</td></tr>`; }).join(''), 'No products found.');
  $('#pall').onchange = e => $('#plist').querySelectorAll('.psel').forEach(c => c.checked = e.target.checked);
}
window.stockFilter = v => { $('#plow').value = v; renderProducts(); };
window.productForm = async (id, pre) => {
  if (!PRODUCTS.length) PRODUCTS = await api('GET', '/api/products');
  const p = id ? PRODUCTS.find(x => x.id === id) : {gst: 5, unit: 'pcs', ...(pre || {})};
  modal(id ? 'Edit product' : 'New product', `<div class="form">
    ${fld('name', 'Name *', p.name, 'text', 'required placeholder="e.g. Sugar 1kg"', 'full')}
    ${fld('price', 'Selling price (incl. GST) *', p.price, 'number', 'step="0.01" min="0" required')}${sel('unit', 'Unit', UNITS.includes(p.unit) ? UNITS : [p.unit, ...UNITS], p.unit)}
    ${id ? '' : fld('stock', 'Opening stock', 0, 'number', 'step="any" min="0"') + whField('warehouse_id', 'Opening stock godown')}
    ${fld('cost', 'Cost price', p.cost, 'number', 'step="0.01" min="0"')}</div>
    <details class="morebox" ${pre && (pre.barcode || pre.category) ? 'open' : ''}><summary>More details (optional)</summary><div class="form" style="margin-top:12px">
    ${fld('barcode', 'Barcode', p.barcode)}${fld('sku', 'SKU (auto if empty)', p.sku)}
    ${fld('category', 'Category', p.category, 'text', 'list="cats"')}<datalist id="cats">${[...new Set(PRODUCTS.map(x => x.category).filter(Boolean))].map(c => `<option>${esc(c)}</option>`).join('')}</datalist>
    ${fld('mrp', 'MRP', p.mrp, 'number', 'step="0.01" min="0"')}${sel('gst', 'GST %', GSTS, p.gst)}${fld('reorder', 'Reorder level', p.reorder, 'number', 'step="any" min="0"')}
    ${id ? `<div><label>Nearest expiry</label><p class="mute" style="margin:9px 0 0">${p.expiry ? esc(p.expiry) : '—'}</p></div>` : fld('expiry', 'Expiry (opening batch)', '', 'date')}
    ${ADV() ? fld('brand', 'Brand', p.brand) : ''}${ADV() || p.hsn ? fld('hsn', 'HSN code', p.hsn) : ''}${!id && ADV() ? fld('batch_no', 'Opening batch no', 'OPENING') : ''}</div></details>`,
    async d => { await api(id ? 'PUT' : 'POST', '/api/products' + (id ? '/' + id : ''), d); toast('Product saved'); PRODUCTS = []; if ($('#plist')) loadProducts(); else if ($('#pg')) pagePOS(); else if (['dashboard', 'categories'].includes(LAST_PAGE)) route(); });
};
window.delProduct = guard(async id => { if (!await ask('Delete this product?', 'Past bills are kept.', {danger: 1, label: 'Delete'})) return; await api('DELETE', '/api/products/' + id); toast('Deleted'); loadProducts(); });
window.adjustForm = async (id, wid, batchId) => {
  const list = await api('GET', '/api/products');
  const {form} = modal('Stock adjustment', `<div class="form">${sel('product_id', 'Product', list.map(p => [p.id, `${p.name} (total ${qtyf(p.stock)} ${p.unit})`]), id, 'full')}
    ${whField('warehouse_id', 'Godown', wid)}<div class="${WH.length > 1 ? '' : 'full'}" ${ADV() ? '' : 'hidden'}><label>Batch</label><select name="batch_id"></select></div>
    ${fld('change', 'Change (+ add / − remove)', '', 'number', 'step="any" required')}${sel('reason', 'Reason', ['Stock count correction', 'Damaged / wastage', 'Expired', 'Self use', 'Free sample', 'Theft / loss', 'Other'], '')}
    <div class="full nb" style="display:none"><div class="form">${fld('batch_no', 'New batch no (optional)', '')}${fld('expiry', 'Expiry (optional)', '', 'date')}</div></div></div>`,
    async d => { await api('POST', '/api/stock/adjust', d); toast('Stock updated'); route(); });
  const bsel = form.querySelector('[name=batch_id]');
  const loadB = guard(async () => {
    const bl = await api('GET', `/api/batches?product_id=${form.product_id.value}&warehouse_id=${form.warehouse_id.value}`);
    bsel.innerHTML = '<option value="">Auto — earliest expiry first / new batch</option>' + bl.map(b => `<option value="${b.id}">${esc(b.batch_no || '(no batch no)')} · ${b.expiry ? 'exp ' + esc(b.expiry) : 'no expiry'} · ${qtyf(b.qty)} ${esc(b.unit)}</option>`).join('');
    if (batchId) { bsel.value = batchId; batchId = null; }
    toggle();
  });
  const toggle = () => { form.querySelector('.nb').style.display = +form.change.value > 0 && !bsel.value ? '' : 'none'; };
  form.product_id.onchange = loadB; form.warehouse_id.onchange = loadB; bsel.onchange = toggle; form.change.oninput = toggle;
  loadB();
};
window.productHistory = guard(async id => {
  const [log, bl] = await Promise.all([api('GET', '/api/stock/log?product_id=' + id), api('GET', '/api/batches?product_id=' + id)]);
  const p = PRODUCTS.find(x => x.id === id) || {name: bl[0] ? bl[0].name : 'Product'};
  modal('Batches & history · ' + p.name, `<div class="ch" style="font-weight:600;margin-bottom:8px">Batches in stock</div>
    <div class="tw">${table(['Godown', 'Batch', 'Expiry', ['Qty', 'r'], ['Cost', 'r'], ''], bl.map(b => `<tr><td>${esc(b.warehouse)}</td><td>${esc(b.batch_no || '—')}</td><td>${expPill(b.expiry)}</td><td class="r"><b>${qtyf(b.qty)}</b> ${esc(b.unit)}</td><td class="r">${money(b.cost)}</td><td class="r"><button type="button" class="btn sm" onclick="adjustForm(${b.product_id}, ${b.warehouse_id}, ${b.id})">Adjust</button></td></tr>`).join(''), 'No stock in any godown.')}</div>
    <div class="ch" style="font-weight:600;margin:18px 0 8px">Movements</div>
    <div class="tw" style="max-height:40vh;overflow:auto">${table(['Date', 'Godown', 'Batch', ['Change', 'r'], 'Reason', 'Ref'], log.map(l => `<tr><td class="nw">${esc(l.date)}</td><td>${esc(l.warehouse || '')}</td><td class="mute">${esc(l.batch_no || '')}</td><td class="r ${l.change < 0 ? 'low' : 'ok'}">${l.change > 0 ? '+' : ''}${qtyf(l.change)}</td><td>${esc(l.reason)}</td><td class="mute">${esc(l.ref)}</td></tr>`).join(''))}</div>`, null, {wide: true});
});
function importProducts() {
  modal('Import products from CSV', `<p class="mute">First row must be headers. Columns: <code>${PCOLS.join(', ')}</code>. Existing products (same SKU) are updated; new ones are created with <code>stock</code> as opening stock.
    Tip: use <b>Export CSV</b> to get a template.</p><input type="file" accept=".csv,text/csv" name="f" required>`, async (d, form) => {
    const f = form.querySelector('[name=f]').files[0];
    if (!f) throw new Error('Choose a CSV file');
    const rowsArr = parseCSV(await f.text());
    if (rowsArr.length < 2) throw new Error('CSV has no data rows');
    const hdr = rowsArr[0].map(h => h.trim().toLowerCase());
    const data = rowsArr.slice(1).map(r => Object.fromEntries(hdr.map((h, i) => [h, (r[i] || '').trim()])));
    const res = await api('POST', '/api/products/import', {rows: data});
    toast(`Imported: ${res.created} new, ${res.updated} updated`);
    if (res.errors.length) modal('Some rows were skipped', `<ul class="steps">${res.errors.map(e => `<li>${esc(e)}</li>`).join('')}</ul>`);
    loadProducts();
  }, {label: 'Import'});
}
function labelsForm() {
  const ids = [...document.querySelectorAll('.psel:checked')].map(c => c.value);
  if (!ids.length) return toast('Tick the products you want labels for', true);
  modal('Print barcode labels', `<p>${ids.length} product(s) selected.</p><div class="form">${fld('copies', 'Copies of each label', 1, 'number', 'min="1" max="100" required')}</div>`,
    async d => openWin(`/print/labels?ids=${ids.join(',')}&copies=${d.copies}`), {label: 'Open labels'});
}

/* ---------- stock, batches, transfers ---------- */
async function pageStock() {
  main.innerHTML = '<h2>Stock & batches</h2><div id="stabs"></div>';
  tabs($('#stabs'), ADV() ? [['godown', 'By godown', stockByGodown], ['batches', 'Batches & expiry', batchList], ['transfers', 'Transfers', transferList],
    ['log', 'Movements', stockLog], ['take', 'Stock take', stockTake]] : [['godown', 'By godown', stockByGodown], ['take', 'Stock take', stockTake], ['log', 'Movements', stockLog]]);
}
async function stockByGodown(el) {
  const r = await api('GET', '/api/reports/stock_godown');
  if (WH.length < 2) { r.columns = ['Product', 'Unit', 'Stock']; r.rows = r.rows.map(x => [x[0], x[1], x[x.length - 1]]); }  // one godown: just the stock
  el.innerHTML = `<div class="row"><input class="grow" id="sgq" placeholder="Search product"><button class="btn" onclick="adjustForm()">Adjust stock</button>${WH.length > 1 ? '<button class="btn p" onclick="transferForm()">Transfer stock</button>' : ''}</div><div class="card tw" id="sgt"></div>
    ${WH.length > 1 ? '' : '<p class="mute sm">Tip: add more godowns under <a href="#godowns">Godowns</a> to keep stock in several places.</p>'}`;
  const draw = () => { const q = $('#sgq').value.toLowerCase();
    $('#sgt').innerHTML = table(r.columns.map((c, i) => i > 1 ? [c, 'r'] : c), r.rows.filter(x => !q || x[0].toLowerCase().includes(q)).map(x => `<tr>${x.map((v, i) => i < 2 ? `<td class="${i ? 'mute' : ''}">${esc(v)}</td>` : `<td class="r ${i === x.length - 1 ? '' : v ? '' : 'mute'}">${i === x.length - 1 ? `<b>${qtyf(v)}</b>` : v ? qtyf(v) : '—'}</td>`).join('')}</tr>`).join(''), 'No products.'); };
  $('#sgq').oninput = draw; draw();
}
async function batchList(el) {
  el.innerHTML = `<div class="row"><input class="grow" id="bq" placeholder="Search product / batch">${WH.length > 1 ? `<select id="bw" style="width:auto"><option value="">All godowns</option>${whOpts().map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select>` : ''}
    <select id="be" style="width:auto"><option value="">Any expiry</option><option value="0">Expired</option><option value="7">Expiring in 7 days</option><option value="30">In 30 days</option><option value="90">In 90 days</option></select></div>
    <div class="card tw" id="bt"></div><p class="mute sm" id="bsum"></p>`;
  let bl = [];
  const load = guard(async () => { const w = $('#bw') ? $('#bw').value : '', e = $('#be').value;
    bl = await api('GET', `/api/batches?warehouse_id=${w}${e !== '' ? '&expiring=' + e : ''}`); draw(); });
  const draw = () => { const q = $('#bq').value.toLowerCase();
    const list = bl.filter(b => !q || [b.name, b.batch_no, b.sku].join(' ').toLowerCase().includes(q));
    $('#bt').innerHTML = table(['Product', ...(WH.length > 1 ? ['Godown'] : []), 'Batch', 'Expiry', ['Qty', 'r'], ['Cost', 'r'], ['Value', 'r'], ''], list.map(b => `<tr><td>${esc(b.name)}</td>${WH.length > 1 ? `<td>${esc(b.warehouse)}</td>` : ''}<td class="mute">${esc(b.batch_no || '—')}</td><td>${expPill(b.expiry)}</td><td class="r"><b>${qtyf(b.qty)}</b> ${esc(b.unit)}</td><td class="r">${money(b.cost)}</td><td class="r">${money(b.qty * b.cost)}</td>
      <td class="r nw"><button class="btn sm" onclick="adjustForm(${b.product_id}, ${b.warehouse_id}, ${b.id})">Adjust</button></td></tr>`).join(''), 'No batches match.');
    $('#bsum').textContent = `${list.length} batches · value ${money(list.reduce((a, b) => a + b.qty * b.cost, 0))}`; };
  $('#bq').oninput = draw; $('#be').onchange = load; if ($('#bw')) $('#bw').onchange = load;
  await load();
}
async function transferList(el) {
  const list = await api('GET', '/api/stock/transfers');
  el.innerHTML = `<div class="row"><button class="btn p" id="tnew">+ New transfer</button></div><div class="card tw">${table(['Transfer', 'Date', 'From', 'To', ['Items', 'r'], ['Value', 'r'], 'By', 'Note', ''],
    list.map(t => `<tr><td>TRF-${t.id}</td><td class="nw">${esc(t.date)}</td><td>${esc(t.from_name)}</td><td>${esc(t.to_name)}</td><td class="r">${t.items}</td><td class="r">${money(t.value)}</td><td class="mute">${esc(t.username)}</td><td class="mute">${esc(t.note)}</td><td class="r"><button class="btn sm" onclick="openWin('/print/transfer/${t.id}')">Challan</button></td></tr>`).join(''),
    WH.length > 1 ? 'No transfers yet.' : 'Add a second godown under Godowns to move stock between them.')}</div>`;
  $('#tnew').onclick = () => transferForm();
}
window.transferForm = guard(async () => {
  if (WH.length < 2) return toast('Add a second godown first (Godowns page)', true);
  const from0 = defWid(), to0 = (WH.find(w => w.id !== from0) || {}).id;
  const prods = await api('GET', '/api/products?warehouse_id=' + from0);
  const m = modal('Transfer stock between godowns', `<div class="form">${sel('from_warehouse_id', 'From godown', whOpts(), from0)}${sel('to_warehouse_id', 'To godown', whOpts(), to0)}
    ${fld('note', 'Note (vehicle, person…)', '', 'text', '', 'full')}</div><br>${prodDatalist(prods)}${lineHead(['batch', 'nocost'])}
    <p class="mute sm" style="margin-top:10px">Leave batch empty to move the earliest-expiring stock first. Batch numbers and expiry dates move with the stock.</p>`, async d => {
    const items = ed.items(); if (!items.length) throw new Error('Add at least one item');
    const r = await api('POST', '/api/stock/transfer', {...d, items});
    toast(r.ref + ' saved'); openWin('/print/transfer/' + r.id); route();
  }, {wide: true, label: 'Transfer', nofocus: true});
  const ed = lineEditor(m.form, prods, ['batch', 'nocost'], null);
  m.form.from_warehouse_id.onchange = guard(async () => {  // show stock of the source godown on each line
    const fresh = await api('GET', '/api/products?warehouse_id=' + m.form.from_warehouse_id.value);
    fresh.forEach(f => { const p = prods.find(x => x.id === f.id); if (p) p.stock = f.stock; });
    m.form.querySelectorAll('.lp').forEach(i => i.dispatchEvent(new Event('change')));
  });
});
async function stockLog(el) {
  const log = await api('GET', '/api/stock/log');
  el.innerHTML = `<div class="row"><button class="btn p" onclick="adjustForm()">Adjust stock</button><input class="grow" id="slq" placeholder="Filter by product / godown / batch / reason / ref"></div><div class="card tw" id="slt"></div>`;
  const draw = () => { const q = $('#slq').value.toLowerCase(); $('#slt').innerHTML = table(['Date', 'Product', ...(WH.length > 1 ? ['Godown'] : []), 'Batch', ['Change', 'r'], 'Reason', 'Ref'], log.filter(l => !q || [l.name, l.warehouse, l.batch_no, l.reason, l.ref].join(' ').toLowerCase().includes(q)).map(l => `<tr><td class="nw">${esc(l.date)}</td><td>${esc(l.name)}</td>${WH.length > 1 ? `<td>${esc(l.warehouse || '')}</td>` : ''}<td class="mute">${esc(l.batch_no || '')}</td><td class="r ${l.change < 0 ? 'low' : 'ok'}">${l.change > 0 ? '+' : ''}${qtyf(l.change)}</td><td>${esc(l.reason)}</td><td class="mute">${esc(l.ref)}</td></tr>`).join('')); };
  $('#slq').oninput = draw; draw();
}
async function stockTake(el, wid) {
  wid = wid || defWid();
  const prods = await api('GET', '/api/products?warehouse_id=' + wid);
  const cats = [...new Set(prods.map(p => p.category || '(none)'))].sort();
  el.innerHTML = `<p class="mute">Count the shelf in one godown, enter the counted quantity and save. Leave blank to skip. Extra stock goes to a "STOCK-TAKE" batch; missing stock is removed earliest-expiry first.</p>
    <div class="row">${WH.length > 1 ? `<select id="stw" style="width:auto">${whOpts().map(([v, t]) => `<option value="${v}" ${v == wid ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>` : ''}${sel('stc', '', [['', 'All categories'], ...cats], '')}<input class="grow" id="stq" placeholder="Search"><button class="btn p" id="stsave">Save count</button></div><div class="card tw" id="stt"></div>`;
  if ($('#stw')) $('#stw').onchange = () => stockTake(el, +$('#stw').value);
  const counts = {};
  const draw = () => {
    const c = N('stc').value, q = $('#stq').value.toLowerCase();
    $('#stt').innerHTML = table(['Product', 'Category', ['System stock', 'r'], ['Counted', 'r'], ['Difference', 'r']], prods.filter(p => (!c || (p.category || '(none)') === c) && (!q || p.name.toLowerCase().includes(q))).map(p => `<tr><td>${esc(p.name)}</td><td class="mute">${esc(p.category)}</td><td class="r">${qtyf(p.stock)} ${esc(p.unit)}</td><td class="r"><input class="stin" data-id="${p.id}" type="number" step="any" min="0" style="width:100px" value="${counts[p.id] ?? ''}"></td><td class="r" id="sd${p.id}"></td></tr>`).join(''));
    $('#stt').querySelectorAll('.stin').forEach(inp => { const upd = () => { counts[inp.dataset.id] = inp.value; const p = prods.find(x => x.id == inp.dataset.id); const dd = inp.value === '' ? '' : +inp.value - p.stock; $('#sd' + p.id).innerHTML = dd === '' ? '' : `<span class="${dd < 0 ? 'low' : dd > 0 ? 'warn' : 'mute'}">${dd > 0 ? '+' : ''}${qtyf(dd)}</span>`; }; inp.oninput = upd; upd(); });
  };
  N('stc').onchange = draw; $('#stq').oninput = draw; draw();
  $('#stsave').onclick = guard(async () => {
    const list = Object.entries(counts).filter(([, v]) => v !== '').map(([id, v]) => ({product_id: +id, counted: v}));
    if (!list.length) return toast('Enter at least one counted quantity', true);
    if (!await ask('Save this stock count?', `${list.length} product(s) will be set to the quantity you counted.`, {label: 'Save count'})) return;
    const r = await api('POST', '/api/stock/take', {counts: list, warehouse_id: wid});
    toast(`${r.changed} product(s) corrected`); stockTake(el, wid);
  });
}

/* ---------- godowns ---------- */
async function pageGodowns() {
  await reloadWH();
  main.innerHTML = `<h2>Godowns</h2><div class="row"><button class="btn p" id="gadd">+ Add godown</button>${WH.length > 1 ? '<button class="btn" onclick="transferForm()">Transfer stock</button>' : ''}</div>
    <div class="grid g4">${WH.map(w => `<div class="card"><div class="ch"><span style="display:flex;align-items:center;gap:10px"><span class="nic-g">${ic('godowns')}</span>${esc(w.name)}</span>${w.is_default ? '<span class="pill">Default</span>' : ''}</div>
      <p class="mute sm" style="margin:-4px 0 12px">${esc([w.code, w.address].filter(Boolean).join(' · ') || 'No address')}</p>
      <div class="tot"><span>Products in stock</span><b>${w.items}</b></div><div class="tot"><span>Stock value (cost)</span><b>${money(w.value)}</b></div>
      <div class="acts" style="justify-content:flex-start;margin-top:12px"><button class="btn sm" data-e="${w.id}">Edit</button>${w.is_default ? '' : `<button class="btn sm" data-def="${w.id}">Make default</button><button class="btn sm d" data-del="${w.id}">Remove</button>`}</div></div>`).join('')}</div>
    <p class="mute sm" style="margin-top:14px">The default godown is used for billing and purchases unless you pick another. Each billing counter can choose its own godown on the POS screen.</p>`;
  const form = w => { w = w || {};
    modal(w.id ? 'Edit godown' : 'New godown', `<div class="form">${fld('name', 'Name *', w.name, 'text', 'required placeholder="e.g. Back Godown"', 'full')}${fld('code', 'Short code', w.code, 'text', 'placeholder="e.g. BG"')}${sel('is_default', 'Default for billing', [['0', 'No'], ['1', 'Yes']], w.is_default ? '1' : '0')}${fld('address', 'Address', w.address, 'text', '', 'full')}</div>`,
      async d => { await api(w.id ? 'PUT' : 'POST', '/api/warehouses' + (w.id ? '/' + w.id : ''), d); toast('Godown saved'); route(); }); };
  $('#gadd').onclick = () => form();
  main.querySelectorAll('[data-e]').forEach(b => b.onclick = () => form(WH.find(w => w.id == b.dataset.e)));
  main.querySelectorAll('[data-def]').forEach(b => b.onclick = guard(async () => { const w = WH.find(x => x.id == b.dataset.def); await api('PUT', '/api/warehouses/' + w.id, {...w, is_default: 1}); toast(w.name + ' is now the default'); route(); }));
  main.querySelectorAll('[data-del]').forEach(b => b.onclick = guard(async () => { const w = WH.find(x => x.id == b.dataset.del); if (!await ask('Remove ' + w.name + '?', 'You can only remove a godown that is empty.', {danger: 1, label: 'Remove'})) return; await api('DELETE', '/api/warehouses/' + w.id); toast('Removed'); route(); }));
}

/* ---------- purchases, POs, purchase returns ---------- */
async function pagePurchases() {
  main.innerHTML = '<h2>Purchases</h2><div id="ptabs"></div>';
  tabs($('#ptabs'), ADV() ? [['pur', 'Purchase bills', purchaseList], ['po', 'Purchase orders', poList], ['ret', 'Returns to supplier', preturnList]]
    : [['pur', 'Purchase bills', purchaseList], ['ret', 'Returns to supplier', preturnList]]);
}
async function purchaseList(el) {
  const list = await api('GET', '/api/purchases');
  el.innerHTML = `<div class="row"><button class="btn p" id="pnew">+ New purchase</button></div><div class="card tw">${table(['#', 'Date', 'Supplier', 'Bill no', ['Total', 'r'], ['Paid', 'r'], ['Due', 'r'], ''],
    list.map(p => `<tr><td>PUR-${p.id}${p.po_id ? `<br><span class="sm mute">PO-${p.po_id}</span>` : ''}</td><td>${esc(p.date)}</td><td>${esc(p.supplier)}</td><td>${esc(p.bill_no)}</td><td class="r">${money(p.total)}</td><td class="r">${money(p.paid)}</td><td class="r ${p.total - p.paid > 0.005 ? 'warn' : ''}">${money(p.total - p.paid)}</td><td><button class="btn sm" onclick="viewPurchase(${p.id})">View</button></td></tr>`).join(''), 'No purchases yet.')}</div>`;
  $('#pnew').onclick = guard(() => purchaseForm());
}
window.viewPurchase = guard(async id => {
  const p = await api('GET', '/api/purchases/' + id);
  modal('PUR-' + id + ' · ' + p.supplier, `<p class="mute">Date ${esc(p.date)} · Bill ${esc(p.bill_no || '-')}${p.warehouse ? ' · into ' + esc(p.warehouse) : ''} ${p.note ? '· ' + esc(p.note) : ''}</p>${table(['Item', 'Batch', ['Qty', 'r'], ['Cost', 'r'], 'Expiry', ['Amount', 'r']], p.items.map(i => `<tr><td>${esc(i.name)}</td><td class="mute">${esc(i.batch_no || '-')}</td><td class="r">${qtyf(i.qty)} ${esc(i.unit)}</td><td class="r">${money(i.cost)}</td><td>${esc(i.expiry)}</td><td class="r">${money(i.qty * i.cost)}</td></tr>`).join(''))}<p class="r"><b>Total ${money(p.total)}</b> · Paid ${money(p.paid)} (${esc(p.paid_mode)})</p>`, null, {wide: true});
});
/* generic line-items editor used by purchase / PO / supplier return forms */
function lineEditor(form, prods, cols, init) {
  const tbl = form.querySelector('.lines');
  const totalEl = form.querySelector('.ltotal');
  const calc = () => { let t = 0; tbl.querySelectorAll('tr.ln').forEach(tr => { const a = (+tr.querySelector('.lq').value || 0) * (+tr.querySelector('.lc').value || 0); tr.querySelector('.la').textContent = money(a); t += a; }); totalEl.textContent = 'Total ' + money(t); return t; };
  const add = (pre = {}) => {
    const tr = document.createElement('tr'); tr.className = 'ln';
    const prod = pre.product_id ? prods.find(p => p.id === pre.product_id) : null;
    tr.innerHTML = `<td>${productPicker(prods, 'lp', prod)}<div class="sm mute li"></div></td><td><input class="lq" type="number" step="any" min="0" value="${pre.qty ?? ''}"></td><td ${cols.includes('nocost') ? 'hidden' : ''}><input class="lc" type="number" step="0.01" min="0" value="${pre.cost ?? ''}"></td>` +
      (cols.includes('batch') ? `<td><input class="lb" placeholder="${cols.includes('price') ? 'Batch no' : 'auto'}" value="${esc(pre.batch_no || '')}"></td>` : '') +
      (cols.includes('price') ? `<td><input class="lpr" type="number" step="0.01" min="0" placeholder="same"></td><td><input class="lm" type="number" step="0.01" min="0" placeholder="same"></td>` : '') +
      (cols.includes('expiry') ? `<td><input class="le" type="date" value="${esc(pre.expiry || '')}"></td>` : '') + `<td class="r la" ${cols.includes('nocost') ? 'hidden' : ''}>₹0.00</td><td><button type="button" class="btn sm d">✕</button></td>`;
    const inp = tr.querySelector('.lp');
    const pick = () => { const p = findProd(prods, inp.value); tr.dataset.pid = p ? p.id : ''; tr.querySelector('.li').textContent = p ? `Stock ${qtyf(p.stock)} ${p.unit} · last cost ${money(p.cost)} · price ${money(p.price)}` : (inp.value ? 'Not found - pick from the list' : '');
      if (p) { inp.value = pLabel(p); const c = tr.querySelector('.lc'); if (c.value === '') c.value = p.cost; } calc(); };
    inp.onchange = pick; if (prod) pick();
    tr.addEventListener('input', calc);
    tr.querySelector('button').onclick = () => { tr.remove(); calc(); };
    tbl.appendChild(tr);
    return tr;
  };
  form.querySelector('.ladd').onclick = () => add().querySelector('.lp').focus();
  (init && init.length ? init : [{}]).forEach(add);
  return {add, calc, items: () => [...tbl.querySelectorAll('tr.ln')].map(tr => ({product_id: tr.dataset.pid, qty: tr.querySelector('.lq').value, cost: tr.querySelector('.lc').value,
    price: tr.querySelector('.lpr') ? tr.querySelector('.lpr').value : '', mrp: tr.querySelector('.lm') ? tr.querySelector('.lm').value : '', expiry: tr.querySelector('.le') ? tr.querySelector('.le').value : '', batch_no: tr.querySelector('.lb') ? tr.querySelector('.lb').value.trim() : ''}))
    .filter(i => i.qty || i.product_id).map(i => { if (!i.product_id) throw new Error('Pick a valid product on every line'); return i; })};
}
const lineHead = cols => `<div class="tw"><table class="lines"><tr><th>Product</th><th style="width:90px">Qty</th>${cols.includes('nocost') ? '' : '<th style="width:100px">Unit cost</th>'}${cols.includes('batch') ? `<th style="width:110px">${cols.includes('price') ? 'Batch no' : 'Batch (optional)'}</th>` : ''}${cols.includes('price') ? '<th style="width:100px">New sell price</th><th style="width:90px">New MRP</th>' : ''}${cols.includes('expiry') ? '<th style="width:140px">Expiry</th>' : ''}${cols.includes('nocost') ? '' : '<th class="r" style="width:90px">Amount</th>'}<th></th></tr></table></div>
  <button type="button" class="btn sm ladd">+ Add line</button> <b style="float:right${cols.includes('nocost') ? ';display:none' : ''}" class="ltotal">Total ₹0.00</b>`;
async function purchaseForm(po) {
  const [sups, prods] = await Promise.all([api('GET', '/api/suppliers'), api('GET', '/api/products')]);
  if (!sups.length) return toast('Add a supplier first', true);
  const cols = ADV() ? ['batch', 'price', 'expiry'] : ['price', 'expiry'];
  const m = modal(po ? `Receive PO-${po.id} · ${po.supplier}` : 'New purchase', `<div class="form f4">${sel('supplier_id', 'Supplier', sups.map(s => [s.id, s.name]), po ? po.supplier_id : '')}${fld('bill_no', 'Supplier bill no', '')}
    ${fld('date', 'Date', todayStr(), 'date')}${fld('note', 'Note', '')}${fld('paid', 'Amount paid now', 0, 'number', 'step="0.01" min="0"')}${sel('paid_mode', 'Paid by', ['cash', 'upi', 'bank', 'card'], 'cash')}${whField('warehouse_id', 'Receive into godown')}</div><br>
    ${prodDatalist(prods)}${lineHead(cols)}`,
    async (d) => {
      const items = ed.items();
      if (!items.length) throw new Error('Add at least one item');
      await api('POST', '/api/purchases', {...d, po_id: po ? po.id : null, items});
      toast('Purchase recorded, stock updated'); route();
    }, {wide: true, label: 'Save purchase', nofocus: true});
  const ed = lineEditor(m.form, prods, cols, po ? po.items.map(i => ({product_id: i.product_id, qty: i.qty, cost: i.cost})) : null);
  m.form.querySelector('[name=paid]').insertAdjacentHTML('afterend', '<a href="#" class="sm" id="pfull">pay full</a>');
  m.form.querySelector('#pfull').onclick = e => { e.preventDefault(); m.form.querySelector('[name=paid]').value = r2(ed.calc()); };
}
async function poList(el) {
  const list = await api('GET', '/api/po');
  el.innerHTML = `<div class="row"><button class="btn p" id="ponew">+ New purchase order</button><button class="btn" id="polow">PO from low-stock items</button></div><div class="card tw">${table(['PO', 'Date', 'Supplier', 'Expected on', ['Lines', 'r'], ['Est. total', 'r'], 'Status', ''],
    list.map(o => `<tr><td>PO-${o.id}</td><td>${esc(o.date)}</td><td>${esc(o.supplier)}</td><td>${esc(o.expected)}</td><td class="r">${o.lines}</td><td class="r">${money(o.total)}</td><td><span class="pill ${o.status === 'cancelled' ? 'x' : o.status === 'open' ? 'o' : ''}">${o.status}</span>${o.purchase_id ? ` <span class="sm mute">PUR-${o.purchase_id}</span>` : ''}</td>
    <td class="r nw"><button class="btn sm" onclick="openWin('/print/po/${o.id}')">Print</button> ${o.status === 'open' ? `<button class="btn sm p" onclick="receivePO(${o.id})">Receive</button> <button class="btn sm d" onclick="cancelPO(${o.id})">Cancel</button>` : ''}</td></tr>`).join(''), 'No purchase orders yet.')}</div>`;
  $('#ponew').onclick = guard(() => poForm(false)); $('#polow').onclick = guard(() => poForm(true));
}
async function poForm(fromLow) {
  const [sups, prods, sug] = await Promise.all([api('GET', '/api/suppliers'), api('GET', '/api/products'), fromLow ? api('GET', '/api/po/suggest') : []]);
  if (!sups.length) return toast('Add a supplier first', true);
  const m = modal('New purchase order', `<div class="form">${sel('supplier_id', 'Supplier', sups.map(s => [s.id, s.name]), '')}${fld('expected', 'Expected delivery', '', 'date')}${fld('note', 'Note for supplier', '', 'text', '', 'full')}</div><br>
    ${prodDatalist(prods)}${lineHead([])}`, async d => {
    const items = ed.items(); if (!items.length) throw new Error('Add at least one item');
    const r = await api('POST', '/api/po', {...d, items});
    toast('Purchase order PO-' + r.id + ' created'); openWin('/print/po/' + r.id);
    if (location.hash === '#purchases' || location.hash === '#orders') route(); else location.hash = '#orders';
  }, {wide: true, label: 'Create PO', nofocus: true});
  const ed = lineEditor(m.form, prods, [], sug.map(s => ({product_id: s.id, qty: s.suggested, cost: s.cost})));
}
window.receivePO = guard(async id => { const o = await api('GET', '/api/po/' + id); purchaseForm(o); });
window.cancelPO = guard(async id => { if (!await ask('Cancel PO-' + id + '?', 'The supplier order is marked as cancelled. Stock does not change.', {danger: 1, label: 'Cancel order'})) return; await api('POST', `/api/po/${id}/cancel`); toast('PO cancelled'); route(); });
async function preturnList(el) {
  const list = await api('GET', '/api/purchase-returns');
  el.innerHTML = `<div class="row"><button class="btn p" id="prnew">+ Return goods to supplier</button></div><div class="card tw">${table(['Debit note', 'Date', 'Supplier', 'Settlement', ['Amount', 'r'], 'Note', ''],
    list.map(r => `<tr><td>${esc(r.dn_no)}</td><td>${esc(r.date)}</td><td>${esc(r.supplier)}</td><td>${r.refund_mode === 'adjust' ? 'Adjusted in account' : esc(r.refund_mode.toUpperCase()) + ' refund'}</td><td class="r">${money(r.amount)}</td><td class="mute">${esc(r.note)}</td><td><button class="btn sm" onclick="openWin('/print/debit-note/${r.id}')">Print</button></td></tr>`).join(''), 'No returns to suppliers yet.')}</div>`;
  $('#prnew').onclick = guard(async () => {
    const [sups, prods] = await Promise.all([api('GET', '/api/suppliers'), api('GET', '/api/products')]);
    if (!sups.length) return toast('Add a supplier first', true);
    const m = modal('Return goods to supplier', `<div class="form">${sel('supplier_id', 'Supplier', sups.map(s => [s.id, `${s.name} (you owe ${money(s.balance)})`]), '')}${sel('refund_mode', 'Settlement', [['adjust', 'Reduce what I owe (adjust in account)'], ['cash', 'Supplier refunds cash'], ['upi', 'Supplier refunds UPI'], ['bank', 'Supplier refunds bank']], 'adjust')}
      ${whField('warehouse_id', 'Return from godown')}${fld('note', 'Reason / note', '', 'text', 'placeholder="Damaged, expired, wrong item…"', 'full')}</div><br>${prodDatalist(prods)}${lineHead(ADV() ? ['batch'] : [])}`, async d => {
      const items = ed.items(); if (!items.length) throw new Error('Add at least one item');
      const r = await api('POST', '/api/purchase-returns', {...d, items});
      toast(r.dn_no + ' saved, stock reduced'); openWin('/print/debit-note/' + r.id); route();
    }, {wide: true, label: 'Save return', nofocus: true});
    const ed = lineEditor(m.form, prods, ADV() ? ['batch'] : [], null);
  });
}

/* ---------- orders: supplier orders + bills on hold ---------- */
async function pageOrders() {
  main.innerHTML = '<h2>Orders</h2><div id="otabs"></div>';
  tabs($('#otabs'), [['po', 'Purchase orders', poList], ['holds', 'Held bills', heldList]]);
}
async function heldList(el) {
  const holds = await api('GET', '/api/holds');
  el.innerHTML = `<div class="card tw">${table(['Name', 'Items in bill', 'By', 'Time', ''], holds.map(h => `<tr><td>${esc(h.label)}</td><td>${h.data.cart.length}</td><td class="mute">${esc(h.username)}</td><td class="mute nw">${esc(h.created_at)}</td><td class="r nw"><button class="btn sm p" data-r="${h.id}">Resume</button> <button class="btn sm d" data-d="${h.id}">Delete</button></td></tr>`).join(''), 'No held bills.')}</div>`;
  el.querySelectorAll('[data-r]').forEach(b => b.onclick = guard(async () => {
    let wid = +store.get('pos_wid'); if (!WH.find(w => w.id === wid)) wid = defWid();
    POS.products = await api('GET', '/api/products?warehouse_id=' + (wid || ''));
    if (await resumeHold(holds.find(x => x.id == b.dataset.r))) location.hash = '#pos';
  }));
  el.querySelectorAll('[data-d]').forEach(b => b.onclick = guard(async () => { if (!await ask('Delete this held bill?', 'The items were never sold, so stock does not change.', {danger: 1, label: 'Delete'})) return; await api('DELETE', '/api/holds/' + b.dataset.d); toast('Deleted'); heldList(el); }));
}

/* ---------- categories (the category field of products, grouped) ---------- */
async function pageCategories() {
  const [prods, sold] = await Promise.all([api('GET', '/api/products'), api('GET', `/api/reports/sales_category?from=${monthStart()}&to=${todayStr()}`)]);
  PRODUCTS = prods;
  const by = {}; prods.forEach(p => { (by[p.category || ''] = by[p.category || ''] || []).push(p); });
  const sales = Object.fromEntries(sold.rows.map(r => [r[0] === '(none)' ? '' : r[0], r[2]])), names = Object.keys(by).sort((a, b) => !a - !b || a.localeCompare(b));
  main.innerHTML = `<h2>Categories</h2><div class="row"><button class="btn p" id="cgadd">+ Add category</button><input class="grow" id="cgq" placeholder="Search category"></div><div class="cats" id="cgl"></div>`;
  const draw = () => {
    const q = $('#cgq').value.trim().toLowerCase(), list = names.filter(n => (n || 'No category').toLowerCase().includes(q));
    $('#cgl').innerHTML = list.map(n => { const l = by[n], low = l.filter(p => p.stock <= p.reorder).length, i = names.indexOf(n);
      return `<div class="card cat"><div class="hd"><span class="pav" style="--h:${hue(n)}">${n ? esc(n[0].toUpperCase()) : '–'}</span><div><h3>${n ? esc(n) : 'No category'}</h3><span class="mute sm">${l.length} <span>${l.length === 1 ? 'product' : 'products'}</span></span></div></div>
        <div><div class="tot"><span>Sales this month</span><b>${rup(sales[n] || 0)}</b></div><div class="tot"><span>Stock value</span><b>${rup(l.reduce((a, p) => a + Math.max(0, p.stock) * p.cost, 0))}</b></div><div class="tot"><span>Low or out of stock</span><b class="${low ? 'warn' : ''}">${low}</b></div></div>
        <div class="acts"><button class="btn sm" data-see="${i}">View</button><button class="btn sm" data-new="${i}">Add product</button><button class="btn sm" data-ren="${i}">${n ? 'Rename' : 'Set'}</button></div></div>`; }).join('') || `<div class="card" style="grid-column:1/-1"><div class="empty">${ic('categories', 28)}<p>${prods.length ? 'No category matches your search.' : 'No categories yet. Add your first product and give it a category.'}</p></div></div>`;
    const on = (k, fn) => main.querySelectorAll(`[data-${k}]`).forEach(b => b.onclick = () => fn(names[+b.dataset[k]]));
    on('see', n => goDo('products', () => { if (n) $('#pcat').value = n; else $('#pcat').value = ''; renderProducts(); }));
    on('new', n => productForm(null, {category: n}));
    on('ren', rename);
  };
  const rename = n => modal(n ? 'Rename category' : 'Set a category', `<div class="form">${fld('to', 'Category name *', n, 'text', 'required maxlength="60" list="cgn"', 'full')}<datalist id="cgn">${names.filter(Boolean).map(x => `<option value="${esc(x)}">`).join('')}</datalist></div>
    <p class="mute" style="margin-bottom:0">${by[n].length} product(s) will move. Use the name of another category to join the two.</p>`, async d => {
    const to = d.to.trim(); if (!to) throw new Error('Enter a name'); if (to === n) return;
    const r = await api('POST', '/api/products/import', {rows: by[n].map(p => ({...p, category: to}))});  // updates by item code, stock is not touched
    if (r.errors.length) throw new Error(r.errors[0]);
    toast(`${r.updated} product(s) moved to ${to}`); route();
  });
  $('#cgadd').onclick = () => modal('Add category', `<div class="form">${fld('name', 'Category name *', '', 'text', 'required maxlength="60" placeholder="e.g. Snacks"', 'full')}</div><p class="mute" style="margin-bottom:0">A category appears once a product uses it, so the next step is adding its first product.</p>`,
    async d => { const n = d.name.trim(); if (!n) throw new Error('Enter a name'); setTimeout(() => productForm(null, {category: n}), 180); }, {label: 'Next'});
  $('#cgq').oninput = draw; draw();
}

/* ---------- sales list & returns ---------- */
async function pageSales() {
  main.innerHTML = '<h2>Sales & Returns</h2><div id="satabs"></div>';
  tabs($('#satabs'), [['inv', 'Invoices', salesList], ...(can('manager') ? [['ret', 'Returns (credit notes)', returnsList]] : [])]);
}
async function salesList(el) {
  el.innerHTML = `<div class="row"><input class="grow" id="sq" placeholder="Invoice no / customer / phone"><input id="sf" type="date" value="${todayStr()}"><input id="st" type="date" value="${todayStr()}"></div><div class="card tw" id="slist"></div><p class="mute" id="ssum"></p>`;
  attachRange('#sf', '#st', loadSales, {all: true, left: false}); $('#sq').oninput = loadSales;
  await loadSales();
}
const loadSales = guard(async () => {
  const list = await api('GET', `/api/sales?q=${encodeURIComponent($('#sq').value)}&from=${$('#sf').value}&to=${$('#st').value}`);
  const ok = list.filter(s => s.status === 'completed');
  $('#ssum').textContent = `${ok.length} invoices · ${money(ok.reduce((a, s) => a + s.total, 0))} total · ${money(ok.reduce((a, s) => a + s.returned, 0))} returned`;
  $('#slist').innerHTML = table(['Invoice', 'Date', 'Customer', 'Cashier', 'Mode', ['Total', 'r'], ['Due', 'r'], 'Status', ''],
    list.map(s => `<tr><td>${esc(s.invoice_no)}</td><td>${esc(s.date)}</td><td>${esc(s.customer || 'Walk-in')}</td><td class="mute">${esc(s.cashier || '')}</td><td>${esc(s.payment_mode)}</td><td class="r">${money(s.total)}${s.returned ? `<br><span class="sm low">−${money(s.returned)} returned</span>` : ''}</td><td class="r ${s.total - s.paid > 0.005 && s.status === 'completed' ? 'warn' : ''}">${s.status === 'completed' ? money(s.total - s.paid) : '-'}</td>
    <td><span class="pill ${s.status === 'cancelled' ? 'x' : ''}">${s.status}</span></td><td class="r nw"><button class="btn sm" onclick="openWin('/invoice/${s.id}')">View</button> ${more(`<button onclick="openWin('/invoice/${s.id}?print=1')">Print invoice</button>${s.status === 'completed' && can('manager') ? `<button onclick="returnForm(${s.id})">Return items</button>${s.returned ? '' : `<button class="d" onclick="cancelSale(${s.id})">Cancel invoice</button>`}` : ''}`)}</td></tr>`).join(''), 'No invoices for this selection.');
});
window.cancelSale = guard(async id => { if (!await ask('Cancel this bill?', 'Its items go back into stock and any udhaar is removed.', {danger: 1, label: 'Cancel bill'})) return; await api('POST', `/api/sales/${id}/cancel`); toast('Invoice cancelled'); loadSales(); });
window.returnForm = guard(async id => {
  const s = await api('GET', '/api/sales/' + id);
  const {form} = modal(`Return items · ${s.invoice_no}`, `<p class="mute">${esc(s.customer || 'Walk-in')} · ${esc(s.date)} · bill ${money(s.total)}. Refund per item = its share of the bill after discount.</p>
    ${table(['Item', ['Sold', 'r'], ['Already returned', 'r'], ['Return qty', 'r'], ['Refund', 'r']], s.items.map(i => { const left = i.qty - i.returned; const unit = (i.taxable + i.gst_amt) / i.qty;
      return `<tr><td>${esc(i.name)}</td><td class="r">${qtyf(i.qty)}</td><td class="r mute">${qtyf(i.returned)}</td><td class="r"><input type="number" class="rq" data-id="${i.id}" data-u="${unit}" step="any" min="0" max="${left}" ${left <= 0 ? 'disabled' : ''} style="width:90px"></td><td class="r rr">₹0.00</td></tr>`; }).join(''))}
    <p class="r"><b id="rtot">Refund ₹0.00</b></p>
    <div class="form">${sel('refund_mode', 'Refund as', [['cash', 'Cash'], ['upi', 'UPI'], ...(s.customer_id ? [['adjust', 'Adjust in customer account (reduce udhaar / store credit)']] : [])], 'cash')}${sel('restock', 'Goods', [['1', 'Put back in stock'], ['0', 'Damaged - do not restock']], '1')}${fld('reason', 'Reason', '', 'text', '', 'full')}</div>`,
    async (d, form) => {
      const items = [...form.querySelectorAll('.rq')].filter(x => +x.value > 0).map(x => ({sale_item_id: x.dataset.id, qty: x.value}));
      if (!items.length) throw new Error('Enter the quantity to return');
      const r = await api('POST', `/api/sales/${id}/return`, {...d, items});
      toast(`${r.cn_no}: refund ${money(r.amount)}`); openWin('/print/credit-note/' + r.id); loadSales();
    }, {wide: true, label: 'Save return'});
  form.addEventListener('input', () => { let t = 0; form.querySelectorAll('.rq').forEach(x => { const a = r2((+x.value || 0) * +x.dataset.u); x.closest('tr').querySelector('.rr').textContent = money(a); t += a; }); form.querySelector('#rtot').textContent = 'Refund ' + money(t); });
});
async function returnsList(el) {
  const list = await api('GET', '/api/returns');
  el.innerHTML = `<div class="card tw">${table(['Credit note', 'Date', 'Invoice', 'Customer', 'Refund', 'Restocked', ['Amount', 'r'], 'Reason', ''],
    list.map(r => `<tr><td>${esc(r.cn_no)}</td><td>${esc(r.date)}</td><td>${esc(r.invoice_no)}</td><td>${esc(r.customer || 'Walk-in')}</td><td>${r.refund_mode === 'adjust' ? 'In account' : esc(r.refund_mode.toUpperCase())}</td><td>${r.restock ? 'Yes' : 'No'}</td><td class="r">${money(r.amount)}</td><td class="mute">${esc(r.reason)}</td><td><button class="btn sm" onclick="openWin('/print/credit-note/${r.id}')">Print</button></td></tr>`).join(''), 'No returns yet.')}</div>`;
}

/* ---------- customers & suppliers ---------- */
function partyPage(kind, label, payLabel) {
  const cust = kind === 'customers';
  return async () => {
    const mgr = can('manager');
    main.innerHTML = `<h2>${label}s</h2><div class="row"><input class="grow" id="cq" placeholder="Search name / phone"><label class="chk"><input type="checkbox" id="cdue"> With dues only</label><button class="btn p" id="cadd">+ Add ${label.toLowerCase()}</button>${mgr ? '<button class="btn" id="cexp">Export CSV</button>' : ''}</div><div class="card tw" id="clist"></div><p class="mute" id="csum"></p>`;
    let list = [];
    const load = guard(async () => {
      list = await api('GET', `/api/${kind}?q=${encodeURIComponent($('#cq').value)}`);
      const shown = $('#cdue').checked ? list.filter(c => c.balance > 0.005) : list;
      $('#csum').innerHTML = `<span>${label}s</span>: ${shown.length} · <span>${cust ? 'Total udhaar to collect' : 'Total you owe'}</span> ${money(shown.reduce((a, c) => a + Math.max(0, c.balance), 0))}`;
      $('#clist').innerHTML = table(['Name', 'Phone', 'Address', 'GSTIN', ...(cust ? [['Credit limit', 'r'], ['Points', 'r']] : []), [cust ? 'Owes you' : 'You owe', 'r'], ''],
        shown.map(c => `<tr><td>${esc(c.name)}</td><td>${esc(c.phone)}</td><td>${esc(c.address)}</td><td class="mute">${esc(c.gstin)}</td>${cust ? `<td class="r mute">${c.credit_limit ? money(c.credit_limit) : '-'}</td><td class="r">${qtyf(c.points)}</td>` : ''}<td class="r ${c.balance > 0.005 ? 'warn' : c.balance < -0.005 ? 'ok' : ''}">${money(c.balance)}</td>
        <td class="r nw">${c.balance > 0.005 ? `<button class="btn sm p" data-pay="${c.id}">${payLabel}</button> ` : ''}<button class="btn sm" data-st="${c.id}">Ledger</button> ${more(`${c.balance > 0.005 && c.phone && cust ? `<a target="_blank" href="${waLink(c.phone, `Namaste ${c.name}, ${CFG.shop_name} par aapka ${money(c.balance)} baaki hai. Kripya jald bhugtan karein. Dhanyavaad!`)}">WhatsApp reminder</a>` : ''}${cust ? `<button data-bills="${c.id}">Bill history</button>` : ''}${mgr ? `<button data-edit="${c.id}">Edit details</button><button class="d" data-del="${c.id}">Delete</button>` : ''}`)}</td></tr>`).join(''), `No ${label.toLowerCase()}s yet.`);
      const on = (attr, fn) => $('#clist').querySelectorAll(`[data-${attr}]`).forEach(b => b.onclick = () => fn(list.find(x => x.id == b.dataset[attr])));
      on('edit', form); on('st', c => statement(kind, c)); on('bills', c => customerBills(c));
      on('del', guard(async c => { if (await ask('Delete ' + c.name + '?', 'Old bills and payments are kept.', {danger: 1, label: 'Delete'})) { await api('DELETE', `/api/${kind}/${c.id}`); toast('Deleted'); load(); } }));
      on('pay', c => modal(`${payLabel} · ${c.name}`, `<div class="form">${fld('amount', `Amount (due ${money(c.balance)})`, c.balance, 'number', `step="0.01" min="0.01" max="${c.balance}" required`)}${sel('mode', 'Mode', ['cash', 'upi', 'card', 'bank'], 'cash')}${fld('note', 'Note', '', 'text', '', 'full')}</div>`, async d => { await api('POST', `/api/${kind}/${c.id}/payment`, d); toast('Payment recorded'); load(); }));
    });
    const form = c => {
      c = c || {};
      modal(c.id ? `Edit ${label.toLowerCase()}` : `New ${label.toLowerCase()}`, `<div class="form">${fld('name', 'Name *', c.name, 'text', 'required', 'full')}${fld('phone', 'Phone', c.phone, 'tel')}${fld('email', 'Email', c.email, 'email')}${fld('gstin', 'GSTIN', c.gstin)}
        ${cust ? fld('credit_limit', 'Credit limit ₹ (0 = no limit)', c.credit_limit || 0, 'number', 'step="0.01" min="0"') : ''}${c.id ? '' : fld('opening', cust ? 'Opening balance (they owe you)' : 'Opening balance (you owe them)', 0, 'number', 'step="0.01"')}
        ${fld('address', 'Address', c.address, 'text', '', 'full')}</div>`,
        async d => { await api(c.id ? 'PUT' : 'POST', `/api/${kind}` + (c.id ? '/' + c.id : ''), d); toast('Saved'); load(); });
    };
    $('#cadd').onclick = () => form(); $('#cq').oninput = load; $('#cdue').onchange = load;
    if ($('#cexp')) $('#cexp').onclick = () => downloadCSV(kind + '.csv', [['Name', 'Phone', 'Email', 'Address', 'GSTIN', 'Balance', ...(cust ? ['Credit limit', 'Points'] : [])], ...list.map(c => [c.name, c.phone, c.email, c.address, c.gstin, c.balance, ...(cust ? [c.credit_limit, c.points] : [])])]);
    await load();
  };
}
async function statement(kind, c) {
  const d = await api('GET', `/api/${kind}/${c.id}/statement`);
  const cust = kind === 'customers';
  const html = table(['Date', 'Particulars', 'Ref', [cust ? 'Debit (udhaar)' : 'Bill / payable', 'r'], [cust ? 'Credit (received)' : 'Paid / returned', 'r'], ['Balance', 'r']],
    d.entries.map(e => `<tr><td>${esc(e.date)}</td><td>${esc(e.kind)}${e.note ? ` <span class="mute">${esc(e.note)}</span>` : ''}</td><td class="mute">${esc(e.ref)}</td><td class="r">${e.debit ? money(e.debit) : ''}</td><td class="r">${e.credit ? money(e.credit) : ''}</td><td class="r"><b>${money(e.balance)}</b></td></tr>`).join(''), 'No transactions yet.');
  const m = modal(`Ledger · ${c.name}`, `<p>Current balance: <b class="${d.party.balance > 0 ? 'warn' : ''}">${money(d.party.balance)}</b> ${cust ? '(they owe you)' : '(you owe them)'}</p><div class="tw" style="max-height:60vh;overflow:auto">${html}</div>`, null,
    {wide: true, extra: '<button type="button" class="btn" data-print>Print</button>'});
  m.form.querySelector('[data-print]').onclick = () => printHTML(`Ledger statement: ${c.name} ${c.phone || ''} · Balance ${money(d.party.balance)}`, html);
}
async function customerBills(c) {
  const list = await api('GET', '/api/sales?customer_id=' + c.id);
  modal(`Bills · ${c.name}`, `<div class="tw" style="max-height:60vh;overflow:auto">${table(['Invoice', 'Date', ['Total', 'r'], ['Due', 'r'], 'Status', ''], list.map(s => `<tr><td>${esc(s.invoice_no)}</td><td>${esc(s.date)}</td><td class="r">${money(s.total)}</td><td class="r">${s.status === 'completed' ? money(s.total - s.paid) : '-'}</td><td>${esc(s.status)}</td><td><button type="button" class="btn sm" onclick="openWin('/invoice/${s.id}')">View</button></td></tr>`).join(''), 'No bills yet.')}</div>
    <p class="mute">${list.filter(s => s.status === 'completed').length} bills · total ${money(list.filter(s => s.status === 'completed').reduce((a, s) => a + s.total, 0))}</p>`, null, {wide: true});
}

/* ---------- expenses ---------- */
async function pageExpenses() {
  main.innerHTML = `<h2>Expenses</h2><div class="row"><input type="date" id="ef" value="${monthStart()}"><input type="date" id="et" value="${todayStr()}"><button class="btn p" id="eadd">+ Add expense</button><button class="btn" id="ecsv">Export CSV</button></div>
    <div class="grid g2x"><div class="card tw" id="elist"></div><div class="card" id="ecat"></div></div>`;
  let data = {items: [], categories: []};
  const load = guard(async () => {
    data = await api('GET', `/api/expenses?from=${$('#ef').value}&to=${$('#et').value}`);
    $('#elist').innerHTML = table(['Date', 'Category', 'Note', 'Mode', 'By', ['Amount', 'r'], ''], data.items.map(e => `<tr><td>${esc(e.date)}</td><td>${esc(e.category)}</td><td class="mute">${esc(e.note)}</td><td>${esc(e.mode)}</td><td class="mute">${esc(e.username)}</td><td class="r">${money(e.amount)}</td><td><button class="btn sm d" data-del="${e.id}">✕</button></td></tr>`).join(''), 'No expenses in this period.');
    const by = {}; data.items.forEach(e => by[e.category] = (by[e.category] || 0) + e.amount);
    const tot = data.items.reduce((a, e) => a + e.amount, 0);
    $('#ecat').innerHTML = `<b>By category</b>${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="tot"><span>${esc(k)}</span><span>${money(v)}</span></div><div class="meter"><i style="width:${(v / tot * 100).toFixed(1)}%"></i></div>`).join('') || '<p class="mute">-</p>'}<div class="tot b"><span>Total</span><span>${money(tot)}</span></div>`;
    $('#elist').querySelectorAll('[data-del]').forEach(b => b.onclick = guard(async () => { if (!await ask('Delete this expense?', '', {danger: 1, label: 'Delete'})) return; await api('DELETE', '/api/expenses/' + b.dataset.del); toast('Deleted'); load(); }));
  });
  attachRange('#ef', '#et', load);
  $('#eadd').onclick = () => modal('Add expense', `<div class="form">${fld('date', 'Date', todayStr(), 'date', 'required')}${fld('category', 'Category *', '', 'text', 'list="ecats" required')}<datalist id="ecats">${data.categories.map(c => `<option>${esc(c)}</option>`).join('')}</datalist>
    ${fld('amount', 'Amount ₹ *', '', 'number', 'step="0.01" min="0.01" required')}${sel('mode', 'Paid by', ['cash', 'upi', 'card', 'bank'], 'cash')}${fld('note', 'Note', '', 'text', '', 'full')}</div>`,
    async d => { await api('POST', '/api/expenses', d); toast('Expense added'); load(); });
  $('#ecsv').onclick = () => downloadCSV('expenses.csv', [['Date', 'Category', 'Amount', 'Mode', 'Note'], ...data.items.map(e => [e.date, e.category, e.amount, e.mode, e.note])]);
  await load();
}

/* ---------- cash register ---------- */
async function pageRegister() {
  const r = await api('GET', '/api/register');
  main.innerHTML = '<h2>Cash register (day open / close)</h2><div id="rgbox"></div><br><div id="rghist"></div>';
  if (!r.open) {
    $('#rgbox').innerHTML = `<form class="card" id="rgopen" style="max-width:420px"><b>Open register</b><p class="mute">Count the cash in the drawer before starting sales.</p>${fld('opening', 'Opening cash ₹', r.last_counted || 0, 'number', 'step="0.01" min="0" required')}<div class="acts"><button class="btn p">Open register</button></div></form>`;
    $('#rgopen').onsubmit = guard(async e => { e.preventDefault(); await api('POST', '/api/register/open', {opening: e.target.opening.value}); toast('Register opened'); route(); });
  } else {
    const s = r.open.summary, o = r.open;
    const line = (k, v, cls = '') => `<div class="tot ${cls}"><span>${k}</span><span>${money(v)}</span></div>`;
    $('#rgbox').innerHTML = `<div class="grid g2"><div class="card"><b>Open since ${esc(o.opened_at)}</b> <span class="mute">by ${esc(o.username)}</span>
      <div style="margin-top:8px">${line('Opening cash', o.opening)}${line('+ Cash sales', s.cash_sales)}${line('+ Cash received from customers', s.customer_receipts)}${line('+ Cash refunds from suppliers', s.supplier_refunds)}
      ${line('− Cash refunds to customers', s.cash_refunds)}${line('− Cash paid to suppliers', s.supplier_payments)}${line('− Cash expenses', s.cash_expenses)}${line('Expected cash in drawer', s.expected, 'b')}</div>
      <p class="mute" style="margin-top:10px">${s.sales_count} bills · total ${money(s.sales_total)} · UPI ${money(s.upi_sales)} · Card ${money(s.card_sales)} · Credit ${money(s.credit_sales)}</p></div>
      <form class="card" id="rgclose"><b>Close register</b><div class="form" style="margin-top:8px">${fld('counted', 'Counted cash ₹', '', 'number', 'step="0.01" min="0" required', 'full')}${fld('note', 'Note', '', 'text', '', 'full')}</div><p id="rgdiff" class="mute"></p><div class="acts"><button class="btn p">Close register</button></div></form></div>`;
    $('#rgclose').counted.oninput = e => { const d = +e.target.value - s.expected; $('#rgdiff').innerHTML = e.target.value === '' ? '' : `Difference: <b class="${Math.abs(d) < 0.01 ? '' : d < 0 ? 'low' : 'warn'}">${d > 0 ? '+' : ''}${money(d)}</b> ${Math.abs(d) < 0.01 ? '(tallied)' : d < 0 ? '(short)' : '(excess)'}`; };
    $('#rgclose').onsubmit = guard(async e => { e.preventDefault(); if (!await ask('Close the day now?', 'The counted cash is saved in the cash box history.', {label: 'Close the day'})) return; const x = await api('POST', '/api/register/close', {counted: e.target.counted.value, note: e.target.note.value}); toast(`Register closed. Difference ${money(x.difference)}`); route(); });
  }
  if (can('manager')) {
    const h = await api('GET', '/api/register/history');
    $('#rghist').innerHTML = `<div class="ch">History</div><div class="card tw">${table(['Opened', 'By', 'Closed', ['Opening', 'r'], ['Expected', 'r'], ['Counted', 'r'], ['Difference', 'r'], 'Note'], h.map(x => `<tr><td>${esc(x.opened_at)}</td><td>${esc(x.opened_by)}</td><td>${esc(x.closed_at || 'open')}</td><td class="r">${money(x.opening)}</td><td class="r">${x.status === 'closed' ? money(x.expected) : '-'}</td><td class="r">${x.status === 'closed' ? money(x.counted) : '-'}</td><td class="r ${x.status === 'closed' && Math.abs(x.counted - x.expected) > 0.01 ? (x.counted < x.expected ? 'low' : 'warn') : ''}">${x.status === 'closed' ? money(x.counted - x.expected) : '-'}</td><td class="mute">${esc(x.note)}</td></tr>`).join(''))}</div>`;
  }
}

/* ---------- reports ---------- */
const REPORTS = [['Sales', [['sales_daily', 'Daily sales'], ['sales_product', 'Sales by product'], ['sales_category', 'Sales by category'], ['sales_cashier', 'Sales by cashier'], ['sales_hourly', 'Sales by hour'], ['payment_modes', 'Payment modes'], ['returns', 'Sales returns'], ['top_customers', 'Top customers']]],
  ['Accounts', [['pnl', 'Profit & Loss'], ['daybook', 'Day book (cash/bank in-out)'], ['expenses', 'Expenses by category'], ['purchases', 'Purchase register'], ['customer_dues', 'Customer dues'], ['supplier_dues', 'Supplier dues']]],
  ['GST', [['gst', 'GST summary (by rate)'], ['gst_hsn', 'HSN-wise summary']]],
  ['Stock', [['stock_valuation', 'Stock valuation'], ['stock_godown', 'Stock by godown'], ['batches', 'Batch-wise stock'], ['expiry', 'Expiry list (batch-wise)'], ['transfers', 'Stock transfers'], ['low_stock', 'Low stock'], ['dead_stock', 'Dead stock (not sold in period)']]]];
const SIMPLE_REPORTS = ['sales_daily', 'sales_product', 'pnl', 'payment_modes', 'expenses', 'customer_dues', 'supplier_dues', 'gst', 'low_stock', 'expiry', 'stock_valuation'];
async function pageReports() {
  main.innerHTML = `<h2>Reports</h2><div class="row"><select name="rk" style="width:auto">${REPORTS.map(([g, l]) => [g, l.filter(([k]) => ADV() || SIMPLE_REPORTS.includes(k))]).filter(([, l]) => l.length).map(([g, l]) => `<optgroup label="${LANG.t(g)}">${l.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</optgroup>`).join('')}</select>
    <input type="date" id="rf" value="${monthStart()}"><input type="date" id="rt" value="${todayStr()}"><button class="btn" id="rcsv">Export CSV</button><button class="btn" id="rprint">Print</button></div><div class="card tw" id="rout"></div>`;
  let cur = null;
  const name = () => N('rk').selectedOptions[0].textContent;
  const run = guard(async () => {
    cur = await api('GET', `/api/reports/${N('rk').value}?from=${$('#rf').value}&to=${$('#rt').value}`);
    const isNum = v => typeof v === 'number', plain = ['pnl', 'daybook', 'payment_modes'].includes(N('rk').value);
    if (plain) $('#rout').dataset.plain = ''; else delete $('#rout').dataset.plain;
    const numCol = cur.columns.map((c, i) => cur.rows.length && cur.rows.every(r => isNum(r[i]) || r[i] === '') && cur.rows.some(r => isNum(r[i])));
    $('#rout').innerHTML = table(cur.columns.map((c, i) => numCol[i] ? [c, 'r'] : c), cur.rows.map(r => `<tr class="${/^(TOTAL|NET PROFIT|GROSS PROFIT|Net sales)$/.test(r[0]) || r[1] === 'TOTAL' ? 'b' : ''}">` + r.map(v => `<td class="${isNum(v) ? 'r' : ''} ${isNum(v) && v < 0 ? 'low' : ''}">${isNum(v) ? v.toLocaleString('en-IN', {maximumFractionDigits: 2}) : esc(v)}</td>`).join('') + '</tr>').join(''), 'No data for this selection.');
  });
  attachRange('#rf', '#rt', run); N('rk').onchange = run;
  $('#rcsv').onclick = () => { if (!cur) return toast('Run a report first', true); downloadCSV(N('rk').value + '.csv', [cur.columns, ...cur.rows]); };
  $('#rprint').onclick = () => { if (!cur) return toast('Run a report first', true); printHTML(`${name()} · ${$('#rf').value} to ${$('#rt').value}`, printable($('#rout'))); };
  run();
}

/* ---------- users & activity (admin) ---------- */
async function pageUsers() {
  const list = await api('GET', '/api/users');
  main.innerHTML = `<h2>Users</h2><div class="row"><button class="btn p" id="uadd">+ Add user</button></div><div class="card tw">${table(['Username', 'Name', 'Role', 'Status', ''], list.map(u => `<tr><td>${esc(u.username)}</td><td>${esc(u.name)}</td><td><span class="pill nc">${({admin: 'Owner', manager: 'Manager', cashier: 'Cashier'})[u.role] || esc(u.role)}</span></td><td>${u.active ? 'Active' : '<span class="low">Disabled</span>'}</td><td class="r"><button class="btn sm" data-e="${u.id}">Edit</button></td></tr>`).join(''))}</div><p class="mute"><b>Cashier</b>: billing, sales list, customers, cash box. <b>Manager</b>: everything except employees, history, backup and shop settings. <b>Owner</b>: everything.</p>`;
  const roles = [['cashier', 'Cashier - only billing'], ['manager', 'Manager - everything except staff'], ['admin', 'Owner - everything']];
  $('#uadd').onclick = () => modal('New user', `<div class="form">${fld('username', 'Username *', '', 'text', 'required minlength="3" autocomplete="off"')}${fld('name', 'Full name', '')}${sel('role', 'Role', roles, 'cashier')}${fld('password', 'Password * (min 6)', '', 'password', 'required minlength="6" autocomplete="new-password"')}</div>`,
    async d => { await api('POST', '/api/users', d); toast('User created'); route(); });
  main.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { const u = list.find(x => x.id == b.dataset.e);
    modal('Edit user · ' + u.username, `<div class="form">${fld('name', 'Full name', u.name)}${sel('role', 'Role', roles, u.role)}${sel('active', 'Status', [['1', 'Active'], ['0', 'Disabled']], u.active ? '1' : '0')}${fld('password', 'Reset password (leave blank to keep)', '', 'password', 'minlength="6" autocomplete="new-password"')}</div>`,
      async d => { await api('PUT', '/api/users/' + u.id, d); toast('Saved'); route(); }); });
}
async function pageActivity() {
  main.innerHTML = `<h2>Activity log</h2><div class="row"><input class="grow" id="aq" placeholder="Search user / action / detail"></div><div class="card tw" id="alist"></div>`;
  const load = guard(async () => { const list = await api('GET', '/api/audit?q=' + encodeURIComponent($('#aq').value));
    $('#alist').innerHTML = table(['Time', 'User', 'Action', 'Detail'], list.map(a => `<tr><td class="nw">${esc(a.ts)}</td><td>${esc(a.user)}</td><td>${esc(a.action)}</td><td class="mute">${esc(a.detail)}</td></tr>`).join('')); });
  $('#aq').oninput = load; await load();
}

/* ---------- settings ---------- */
async function pageSettings() {
  const s = await api('GET', '/api/settings');
  const admin = can('admin');
  main.innerHTML = `<h2>Settings</h2><div class="grid g2">
    ${admin ? `<form class="card" id="sf1"><b>Shop details (printed on invoices)</b><div class="form" style="margin-top:10px">
    ${fld('shop_name', 'Shop name', s.shop_name, 'text', '', 'full')}${fld('shop_address', 'Address', s.shop_address, 'text', '', 'full')}${fld('shop_phone', 'Phone', s.shop_phone)}${fld('shop_gstin', 'GSTIN', s.shop_gstin)}${fld('invoice_footer', 'Invoice footer', s.invoice_footer, 'text', '', 'full')}</div><div class="acts"><button class="btn p">Save</button></div></form>
    <div class="card"><b>Language</b><p class="mute">Choose the language for this phone or computer.</p><div class="seg" style="grid-template-columns:1fr 1fr"><button type="button" data-l="en" class="${LANG.get() === 'en' ? 'on' : ''}">English</button><button type="button" data-l="hi" class="${LANG.get() === 'hi' ? 'on' : ''}">हिंदी</button></div></div>
    <form class="card" id="sf4"><b>Extra features</b><p class="mute">Most shops don't need these. Turn on to use godowns, batch numbers, orders to suppliers and more reports.</p>
      <div class="form">${sel('simple_mode', 'Extra features', [['1', 'Off (simple)'], ['0', 'On']], CFG.simple_mode === '0' ? '0' : '1', 'full')}</div><div class="acts"><button class="btn p">Save</button></div></form>
    <form class="card" id="sf3"><b>Billing & loyalty</b><div class="form" style="margin-top:10px">${sel('round_off', 'Round bill total to nearest ₹1', [['1', 'Yes'], ['0', 'No']], s.round_off)}${sel('loyalty_enabled', 'Loyalty points', [['1', 'On'], ['0', 'Off']], s.loyalty_enabled)}
    ${fld('loyalty_earn_per', 'Earn 1 point for every ₹', s.loyalty_earn_per, 'number', 'step="1" min="1"')}${fld('loyalty_point_value', 'Value of 1 point when redeemed ₹', s.loyalty_point_value, 'number', 'step="0.01" min="0"')}</div><div class="acts"><button class="btn p">Save</button></div></form>` : ''}
    <form class="card" id="sf2"><b>Change my password</b><div class="form" style="margin-top:10px">${fld('old', 'Current password', '', 'password', 'required', 'full')}${fld('new', 'New password (min 6)', '', 'password', 'required minlength="6"', 'full')}</div><div class="acts"><button class="btn p">Change</button></div></form>
    ${admin ? `<div class="card"><b>Backup</b><p class="mute">Download a full copy of the database (all products, bills, customers, accounts). Keep it somewhere safe — e.g. Google Drive — every week.</p><div class="acts"><a class="btn p" href="/api/backup">Download backup</a></div></div>` : ''}
    <div class="card"><b>Signed in</b><p class="mute">${esc(ME.name || ME.user)} (${esc(ME.user)}) · ${esc(ME.role)} · shop code <b>${esc((ME.shop || {}).code || '')}</b></p><div class="acts"><button class="btn d" id="soBtn">${ic('logout', 16)} Sign out</button></div></div>
    <div class="card"><b>Keyboard shortcuts (Billing)</b><p class="mute">F2 – search / scan · F4 – customer · F8 – hold bill · F9 – checkout · Esc – close dialog</p></div></div>`;
  const grab = f => { const o = {}; new FormData(f).forEach((v, k) => o[k] = v); return o; };
  const saveCfg = guard(async e => { e.preventDefault(); CFG = await api('PUT', '/api/settings', grab(e.target)); toast('Saved'); });
  if (admin) { $('#sf1').onsubmit = saveCfg; $('#sf3').onsubmit = saveCfg; }
  $('#soBtn').onclick = signOut;
  main.querySelectorAll('[data-l]').forEach(b => b.onclick = () => LANG.set(b.dataset.l));
  if ($('#sf4')) $('#sf4').onsubmit = guard(async e => { e.preventDefault(); CFG = await api('PUT', '/api/settings', grab(e.target)); toast('Saved'); start(); });
  $('#sf2').onsubmit = guard(async e => { e.preventDefault(); await api('POST', '/api/change-password', grab(e.target)); e.target.reset(); toast('Password changed'); });
}

/* ---------- POS ---------- */
const POS = {cart: [], products: [], customers: [], cat: '', holdId: null};
async function pagePOS() {
  let saved = null; try { saved = +localStorage.getItem('pos_wid'); } catch (e) {}
  POS.wid = WH.find(w => w.id === saved) ? saved : defWid();
  [POS.products, POS.customers, CFG] = await Promise.all([api('GET', '/api/products?warehouse_id=' + (POS.wid || '')), api('GET', '/api/customers'), api('GET', '/api/settings')]);
  const holds = await api('GET', '/api/holds');
  const cats = [...new Set(POS.products.map(p => p.category).filter(Boolean))].sort();
  main.innerHTML = `<div class="pos"><div><div class="row"><input class="grow" id="ps" placeholder="Search items or scan barcode / SKU  ·  F2" autocomplete="off">
    ${WH.length > 1 ? `<select id="pwh" style="width:auto" title="Billing from godown">${WH.map(w => `<option value="${w.id}" ${w.id === POS.wid ? 'selected' : ''}>Billing from: ${esc(w.name)}</option>`).join('')}</select>` : ''}
    <button class="btn" id="pcust" title="Add an item that is not in the product list">${ic('plus', 16)} Custom item</button><button class="btn" id="pholds">${ic('clock', 16)} <span>Held bills</span> (${holds.length})</button><a class="btn wide" href="#sales">${ic('sales', 16)} <span>All invoices</span></a></div>
    <div class="chips"><button class="chip ${POS.cat ? '' : 'on'}" data-c="">All</button>${cats.map(c => `<button class="chip ${POS.cat === c ? 'on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div><div class="pgrid" id="pg"></div></div>
  <div class="card cart" id="cartbox"><div class="chead">${ic('pos')}<span class="grow">Current bill</span>${POS.holdId ? '<span class="pill o">resumed</span>' : ''}<span class="badge" id="ccount">0</span></div>
    <div class="cbody"><table id="ct"></table>
    <div style="margin-top:12px" class="form">
      <div class="full"><label>Customer (F4)</label><div style="display:flex;gap:6px"><select name="pc">${[['', 'Walk-in customer'], ...POS.customers.map(c => [c.id, c.name + (c.phone ? ' · ' + c.phone : '')])].map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select><button type="button" class="btn" id="pcnew" title="New customer">+</button></div><div class="sm mute" id="pcinfo"></div></div>
      <div class="full"><label>Payment</label><div class="seg" id="pmodes">${[['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['split', 'Split'], ['credit', 'Udhaar']].map(([k, t]) => `<button type="button" data-m="${k}" class="${k === 'cash' ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      ${fld('pd', 'Discount (₹ or %)', '', 'text', 'placeholder="0 or 5%"')}<div id="ptsbox" style="display:none">${fld('pr', 'Redeem points', '', 'number', 'step="1" min="0"')}</div>
      <div id="cashbox">${fld('ptend', 'Cash received ₹', '', 'number', 'step="0.01" min="0"')}<div class="qcash">${[100, 200, 500, 2000].map(v => `<button type="button" data-q="${v}">₹${v}</button>`).join('')}<button type="button" data-q="exact">Exact</button></div></div>
      <div id="paidbox" style="display:none">${fld('pp', 'Paid now ₹', 0, 'number', 'step="0.01" min="0"')}</div>
      <div id="splitbox" style="display:none" class="full"><div class="form f3">${fld('sc', 'Cash', '', 'number', 'step="0.01" min="0"')}${fld('su', 'UPI', '', 'number', 'step="0.01" min="0"')}${fld('sk', 'Card', '', 'number', 'step="0.01" min="0"')}</div></div>
    </div>
    </div>
    <div class="cfoot"><div id="ptot"></div>
    <div class="acts" style="margin-top:12px"><button class="btn" id="pclear" title="Clear bill">${ic('x', 16)}</button><button class="btn" id="phold" title="Hold bill (F8)">Hold</button><button class="btn p" id="pco">Checkout <kbd>F9</kbd></button></div><div class="err" id="perr"></div></div></div></div></div>
  <button id="cartbar" class="hide"></button>`;
  const search = $('#ps');
  search.oninput = posGrid;
  search.onkeydown = e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = search.value.trim().toLowerCase();
    if (!q) return;
    let m = POS.products.filter(p => (p.barcode && p.barcode.toLowerCase() === q) || p.sku.toLowerCase() === q);
    if (m.length !== 1) m = posFilter(q);
    if (m.length === 1) { posAdd(m[0].id); search.value = ''; posGrid(); } else if (m.length) toast('Multiple matches - tap the item'); else notFound(search.value.trim());
  };
  main.querySelectorAll('.chip').forEach(b => b.onclick = () => { POS.cat = b.dataset.c; main.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)); posGrid(); });
  POS.mode = 'cash';
  $('#pmodes').querySelectorAll('button').forEach(b => b.onclick = () => { POS.mode = b.dataset.m; $('#pmodes').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); posRender(); });
  N('pc').onchange = posRender;
  ['pd', 'pp', 'pr', 'ptend', 'sc', 'su', 'sk'].forEach(n => N(n).oninput = posRender);
  $('#pclear').onclick = () => { POS.cart = []; POS.holdId = null; N('pd').value = ''; N('pr').value = ''; posRender(); };
  $('#pco').onclick = posCheckout;
  $('#phold').onclick = posHold;
  $('#pholds').onclick = () => posHolds(holds);
  $('#pcnew').onclick = () => modal('New customer', `<div class="form">${fld('name', 'Name *', '', 'text', 'required', 'full')}${fld('phone', 'Phone', '', 'tel')}${fld('address', 'Address', '')}</div>`, async d => {
    const c = await api('POST', '/api/customers', d); POS.customers.push(c);
    N('pc').insertAdjacentHTML('beforeend', `<option value="${c.id}">${esc(c.name + (c.phone ? ' · ' + c.phone : ''))}</option>`); N('pc').value = c.id; posRender(); toast('Customer added');
  });
  if (POS.restore) { const d = POS.restore; POS.restore = null; N('pc').value = d.customer_id || ''; N('pd').value = d.discount || ''; }
  if ($('#pwh')) $('#pwh').onchange = async () => {
    if (POS.cart.length && !await ask('Change godown?', 'The current bill will be cleared.', {label: 'Change'})) { $('#pwh').value = POS.wid; return; }
    POS.cart = []; POS.holdId = null; try { localStorage.setItem('pos_wid', $('#pwh').value); } catch (e) {} pagePOS();
  };
  $('#pcust').onclick = () => customItem();
  main.querySelectorAll('.qcash button').forEach(b => b.onclick = () => { N('ptend').value = b.dataset.q === 'exact' ? posTotals().total : b.dataset.q; posRender(); });
  if (window.IntersectionObserver) {  // hide the floating cart bar while the bill itself is on screen
    POS.io && POS.io.disconnect();
    POS.io = new IntersectionObserver(es => { POS.cartVisible = es[0].isIntersecting; $('#cartbar') && $('#cartbar').classList.toggle('hide', POS.cartVisible || !POS.cart.length); });
    POS.io.observe(main.querySelector('#cartbox .cfoot'));
  }
  $('#cartbar').onclick = () => $('#cartbox').scrollIntoView({behavior: REDUCED.matches ? 'auto' : 'smooth', block: 'start'});
  posGrid(); posRender(); if (matchMedia('(min-width: 961px)').matches) search.focus({preventScroll: true});
}
let CUSTOM_SEQ = 0;
function customItem(pre = {}) {
  const {form} = modal('Custom item', `<p class="mute" style="margin-top:0">For loose or one-off items that are not in your product list. Stock is not tracked.</p>
    <div class="form">${fld('name', 'Item name *', pre.name || '', 'text', 'required maxlength="80" placeholder="e.g. Loose chana, Carry bag"', 'full')}
    ${fld('price', 'Price per unit (incl. GST) *', '', 'number', 'step="0.01" min="0" required')}${fld('qty', 'Quantity *', 1, 'number', 'step="any" min="0.001" required')}
    ${sel('unit', 'Unit', UNITS, 'pcs')}${sel('gst', 'GST %', GSTS, 0)}</div>`, async d => {
    if (!(+d.qty > 0)) throw new Error('Enter a quantity');
    POS.cart.push({id: 'c' + (++CUSTOM_SEQ), custom: true, name: d.name.trim(), price: +d.price, mrp: +d.price, gst: +d.gst, unit: d.unit, stock: Infinity, qty: +d.qty});
    posRender(); toast('Added ' + d.name.trim());
  }, {label: 'Add to bill'});
  form.price.focus();
}
function notFound(code) {
  const m = modal('Item not found', `<p>No product matches <b>${esc(code)}</b>.</p><p class="mute">Add it to this bill as a custom item${can('manager') ? ', or create it as a new product with this barcode' : ''}.</p>`, null,
    {extra: `<button type="button" class="btn" data-ci>Add as custom item</button>${can('manager') ? '<button type="button" class="btn p" data-np>Create product</button>' : ''}`});
  m.form.querySelector('[data-ci]').onclick = () => { m.close(); customItem({name: /^\d+$/.test(code) ? '' : code}); };
  if (m.form.querySelector('[data-np]')) m.form.querySelector('[data-np]').onclick = async () => {
    m.close(); PRODUCTS = await api('GET', '/api/products');
    await productForm(null, /^[0-9A-Za-z-]+$/.test(code) && /\d/.test(code) ? {barcode: code} : {name: code});
  };
}
const hue = s => { let h = 0; for (const c of String(s || '')) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
const posFilter = q => POS.products.filter(p => (!POS.cat || p.category === POS.cat) && (!q || (p.name + ' ' + p.sku + ' ' + (p.barcode || '') + ' ' + p.category + ' ' + (p.brand || '')).toLowerCase().includes(q)));
function posGrid() {
  const list = posFilter($('#ps').value.trim().toLowerCase()).sort((x, y) => (x.stock <= 0) - (y.stock <= 0)).slice(0, 120);  // in-stock items first
  $('#pg').innerHTML = list.map(p => `<button class="pcard ${p.stock <= 0 ? 'out' : ''}" data-id="${p.id}"><span class="pav" style="--h:${hue(p.category)}">${esc((p.name[0] || '?').toUpperCase())}</span>
    <span class="st ${p.stock <= 0 ? 'no' : p.stock <= p.reorder ? 'lo' : ''}">${p.stock <= 0 ? 'Out' : qtyf(p.stock) + ' ' + esc(p.unit)}</span><b>${esc(p.name)}</b>
    <span class="pr"><strong>${money(p.price)}</strong>${p.mrp > p.price ? `<s>${money(p.mrp)}</s>` : ''}<span class="u">/ ${esc(p.unit)}</span></span></button>`).join('') || `<div class="empty" style="grid-column:1/-1">${ic('inbox', 30)}<p>No items match your search</p></div>`;
  $('#pg').querySelectorAll('.pcard').forEach(b => b.onclick = () => posAdd(+b.dataset.id));
}
function posAdd(id) {
  const p = POS.products.find(x => x.id === id);
  const line = POS.cart.find(x => x.id === id);
  const have = line ? line.qty : 0;
  let q = 1;
  POS.flash = id;
  if (have + 1 > p.stock + 1e-9) { if (p.stock > have) q = p.stock - have; else return toast(`Only ${qtyf(p.stock)} ${p.unit} of ${p.name} in stock`, true); }
  if (line) line.qty = +(line.qty + q).toFixed(3); else POS.cart.push({id, name: p.name, price: p.price, mrp: p.mrp, gst: p.gst, unit: p.unit, stock: p.stock, qty: q});
  posRender();
}
function posCustomer() { return POS.customers.find(c => String(c.id) === N('pc').value); }
function posTotals() {
  const sub = r2(POS.cart.reduce((a, l) => a + r2(l.qty * l.price), 0));
  const dv = String(N('pd').value || '').trim();
  let disc = dv.endsWith('%') ? r2(sub * (parseFloat(dv) || 0) / 100) : (parseFloat(dv) || 0);
  disc = Math.min(Math.max(disc, 0), sub);
  const cust = posCustomer();
  const loyalty = CFG.loyalty_enabled === '1';
  let pts = loyalty && cust ? Math.min(Math.max(Math.floor(+N('pr').value || 0), 0), Math.floor(cust.points)) : 0;
  let pv = r2(pts * (+CFG.loyalty_point_value || 0));
  if (pv > sub - disc) { pts = Math.floor((sub - disc) / (+CFG.loyalty_point_value || 1)); pv = r2(pts * (+CFG.loyalty_point_value || 0)); }
  const net = r2(sub - disc - pv);
  const total = CFG.round_off === '1' ? Math.floor(net + 0.5 + 1e-9) : net;
  const savings = r2(POS.cart.reduce((a, l) => a + Math.max(0, (l.mrp || 0) - l.price) * l.qty, 0) + disc + pv);
  return {sub, disc, pts, pv, net, total, round: r2(total - net), savings};
}
function posRender() {
  $('#ct').innerHTML = POS.cart.map((l, i) =>
    `<tr class="${l.id === POS.flash ? 'new' : ''}"><td><div class="iname">${esc(l.name)}${l.custom ? '<span class="cpill">custom</span>' : ''}</div><span class="mute sm">${money(l.price)} / ${esc(l.unit)}</span></td><td class="nw"><span class="step"><button type="button" data-dec="${i}" aria-label="Less">${ic('minus', 14)}</button><input type="number" step="any" min="0" value="${l.qty}" data-i="${i}" class="qin" aria-label="Quantity"><button type="button" data-inc="${i}" aria-label="More">${ic('plus', 14)}</button></span></td><td class="r"><b>${money(l.qty * l.price)}</b></td><td style="width:28px"><button class="rm" data-rm="${i}" aria-label="Remove">${ic('x', 16)}</button></td></tr>`).join('') +
    (POS.cart.length ? '' : `<tr><td colspan="4"><div class="empty">${ic('pos', 30)}<p>Cart is empty<br><span class="sm">Scan a barcode or tap an item to start</span></p></div></td></tr>`);
  $('#ct').querySelectorAll('[data-inc]').forEach(b => b.onclick = () => { const l = POS.cart[+b.dataset.inc]; if (l.qty + 1 > l.stock + 1e-9) return toast(`Only ${qtyf(l.stock)} ${l.unit} in stock`, true); l.qty = +(l.qty + 1).toFixed(3); posRender(); });
  $('#ct').querySelectorAll('[data-dec]').forEach(b => b.onclick = () => { const i = +b.dataset.dec, l = POS.cart[i]; l.qty = +(l.qty - 1).toFixed(3); if (l.qty <= 0) POS.cart.splice(i, 1); posRender(); });
  $('#ct').querySelectorAll('.qin').forEach(inp => {
    inp.onchange = () => { const l = POS.cart[+inp.dataset.i]; let q = +inp.value; if (!(q > 0)) { POS.cart.splice(+inp.dataset.i, 1); } else { if (q > l.stock) { toast(`Only ${qtyf(l.stock)} ${l.unit} in stock`, true); q = l.stock; } l.qty = q; } posRender(); };
  });
  $('#ct').querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { POS.cart.splice(+b.dataset.rm, 1); posRender(); });
  const cust = posCustomer(), mode = POS.mode;
  const loyalty = CFG.loyalty_enabled === '1';
  $('#pcinfo').innerHTML = cust ? `Owes ${money(cust.balance)}${cust.credit_limit ? ' · limit ' + money(cust.credit_limit) : ''}${loyalty ? ` · <b>${qtyf(cust.points)} points</b>` : ''}` : '';
  $('#ptsbox').style.display = loyalty && cust && cust.points >= 1 ? '' : 'none';
  $('#cashbox').style.display = mode === 'cash' ? '' : 'none';
  $('#paidbox').style.display = mode === 'credit' ? '' : 'none';
  $('#splitbox').style.display = mode === 'split' ? '' : 'none';
  const t = posTotals();
  let paid = t.total, extra = '';
  if (mode === 'credit') paid = Math.min(Math.max(+N('pp').value || 0, 0), t.total);
  if (mode === 'split') { paid = r2((+N('sc').value || 0) + (+N('su').value || 0) + (+N('sk').value || 0)); extra = `<div class="tot"><span>Split entered</span><span class="${paid > t.total + 0.005 ? 'low' : ''}">${money(paid)}</span></div>`; }
  if (mode === 'cash' && N('ptend').value !== '') { const ch = +N('ptend').value - t.total; extra = `<div class="tot ${ch < 0 ? 'low' : 'b2'}"><span>${ch < 0 ? 'Short by' : 'Return change'}</span><span>${money(Math.abs(ch))}</span></div>`; }
  const due = r2(t.total - paid);
  const earn = loyalty && cust && +CFG.loyalty_earn_per > 0 ? Math.floor(t.total / +CFG.loyalty_earn_per + 1e-9) : 0;
  $('#ptot').innerHTML = `<div class="tot"><span>Items</span><span>${POS.cart.length} (${qtyf(POS.cart.reduce((a, l) => a + l.qty, 0))} qty)</span></div><div class="tot"><span>Subtotal</span><span>${money(t.sub)}</span></div>` +
    (t.disc ? `<div class="tot"><span>Discount</span><span>-${money(t.disc)}</span></div>` : '') + (t.pv ? `<div class="tot"><span>Points (${t.pts})</span><span>-${money(t.pv)}</span></div>` : '') +
    (t.round ? `<div class="tot"><span>Round off</span><span>${t.round > 0 ? '+' : ''}${t.round.toFixed(2)}</span></div>` : '') +
    `<div class="tot b"><span>Total</span><span>${money(t.total)}</span></div>${extra}` + (due > 0.005 && mode !== 'cash' ? `<div class="tot"><span>Goes on udhaar</span><span class="warn">${money(due)}</span></div>` : '') +
    `<div class="mute sm"><span>Prices include GST</span>${t.savings > 0.005 ? ` · <span>Customer saves</span> ${money(t.savings)}` : ''}${earn ? ` · +${earn} <span>points</span>` : ''}</div>`;
  const nItems = POS.cart.length;
  $('#ccount').textContent = nItems;
  if (POS.flash) { const c = $('#ccount'); c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump'); POS.flash = null; }
  $('#pco').innerHTML = nItems ? `<span>Save bill</span>&nbsp;${money(t.total)}` : '<span>Save bill</span>';
  $('#cartbar').classList.toggle('hide', !nItems || !!POS.cartVisible);
  $('#cartbar').innerHTML = `<span>${ic('pos', 18)} ${nItems} <span>${nItems === 1 ? 'item' : 'items'}</span></span><span><span>See bill</span> ${money(t.total)} →</span>`;
}
const posCheckout = guard(async () => {
  if (!POS.cart.length) return toast('Cart is empty', true);
  const btn = $('#pco'); btn.disabled = true;
  try {
    const t = posTotals();
    const r = await api('POST', '/api/sales', {items: POS.cart.map(l => l.custom ? {custom: {name: l.name, price: l.price, gst: l.gst, unit: l.unit}, qty: l.qty} : {product_id: l.id, qty: l.qty}), customer_id: N('pc').value || null, warehouse_id: POS.wid,
      payment_mode: POS.mode, discount: t.disc, paid: N('pp').value || 0, redeem_points: t.pts || 0, hold_id: POS.holdId,
      split: {cash: N('sc').value, upi: N('su').value, card: N('sk').value}});
    const tend = POS.mode === 'cash' && N('ptend').value !== '' ? +N('ptend').value - r.total : null;
    POS.cart = []; POS.holdId = null;
    const link = location.origin + '/invoice/' + r.id;
    const msg = `${CFG.shop_name}\nBill ${r.invoice_no}: ${money(r.total)}${r.due > 0 ? `\nBalance due: ${money(r.due)}` : ''}${r.points_earned ? `\nPoints earned: ${r.points_earned}` : ''}\nThank you! Visit again.`;
    modal('Sale complete · ' + r.invoice_no, `<div class="done"><svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="24"/><path pathLength="1" d="m14 25 7 7 13-15"/></svg><div class="amt">${money(r.total)}</div>${tend != null && tend >= 0 ? `<p style="font-size:18px">Return change: <b>${money(tend)}</b></p>` : ''}${r.due > 0 ? `<p class="warn">On udhaar: ${money(r.due)}</p>` : ''}</div>
      <div class="row" style="margin:14px 0 0;justify-content:center"><button type="button" class="btn p" onclick="openWin('/invoice/${r.id}?print=1')">Print invoice</button><button type="button" class="btn" onclick="openWin('/invoice/${r.id}')">View</button>
      ${r.customer_phone ? `<a class="btn" target="_blank" href="${waLink(r.customer_phone, msg)}">Send on WhatsApp</a>` : ''}</div>`, null, {label: 'New bill'});
    pagePOS();
  } finally { btn.disabled = false; }
});
const posHold = guard(async () => {
  if (!POS.cart.length) return toast('Cart is empty', true);
  const cust = posCustomer();
  const {form} = modal('Keep this bill aside', `<div class="form">${fld('label', 'Name for this bill', cust ? cust.name : 'Bill ' + new Date().toLocaleTimeString().slice(0, 5), 'text', 'maxlength="60"', 'full')}</div>`, async d => {
    if (POS.holdId) await api('DELETE', '/api/holds/' + POS.holdId);
    await api('POST', '/api/holds', {label: d.label, data: {cart: POS.cart, customer_id: N('pc').value, discount: N('pd').value}});
    POS.cart = []; POS.holdId = null; toast('Bill held'); pagePOS();
  }, {label: 'Hold'});
  form.label.select();
});
function posHolds(holds) {
  const m = modal('Held bills', holds.length ? table(['Name', 'Items', 'By', 'Time', ''], holds.map(h => `<tr><td>${esc(h.label)}</td><td>${h.data.cart.length}</td><td class="mute">${esc(h.username)}</td><td class="mute">${esc(h.created_at)}</td><td class="r nw"><button type="button" class="btn sm p" data-r="${h.id}">Resume</button> <button type="button" class="btn sm d" data-d="${h.id}">Delete</button></td></tr>`).join('')) : '<p class="mute">No held bills.</p>', null, {wide: true});
  m.form.querySelectorAll('[data-r]').forEach(b => b.onclick = async () => { if (await resumeHold(holds.find(x => x.id == b.dataset.r))) { m.close(); pagePOS(); } });
  m.form.querySelectorAll('[data-d]').forEach(b => b.onclick = guard(async () => { await api('DELETE', '/api/holds/' + b.dataset.d); m.close(); toast('Deleted'); pagePOS(); }));
}
async function resumeHold(h) {
    if (POS.cart.length && !await ask('Replace the current bill?', 'The items in the bill you are making now will be removed.', {label: 'Replace'})) return false;
    POS.cart = h.data.cart.map(l => { if (l.custom) return {...l, stock: Infinity}; const p = POS.products.find(x => x.id === l.id); return p ? {...l, price: p.price, mrp: p.mrp, stock: p.stock, qty: Math.min(l.qty, p.stock)} : null; }).filter(l => l && l.qty > 0);
    POS.holdId = h.id; POS.restore = h.data;
    return true;
}
document.addEventListener('keydown', e => {
  if (!$('#ps') || document.querySelector('.ov:not(.closing)')) return;
  const k = {F2: () => $('#ps').focus(), F4: () => N('pc').focus(), F8: posHold, F9: posCheckout}[e.key];
  if (k) { e.preventDefault(); k(); }
});

/* ---------- platform console (platform admin only) ---------- */
const slugify = t => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30);
const genPass = () => { const a = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const r = new Uint32Array(10); crypto.getRandomValues(r); return [...r].map(x => a[x % a.length]).join(''); };
function shareCreds(sh, username, password) {
  const url = location.origin + '/?shop=' + encodeURIComponent(sh.slug);
  const text = `${sh.name} - Grocery ERP login\nLink: ${url}\nShop code: ${sh.slug}\nUsername: ${username}\nPassword: ${password}\n\nPlease change the password after your first sign-in (Settings).`;
  const m = modal('Login details · ' + sh.name, `<p class="mute">Share these with the shop owner. The password is shown only now.</p>
    <div class="card" style="font-family:ui-monospace,monospace;white-space:pre-wrap;font-size:13px">${esc(text)}</div>`, null,
    {extra: `<button type="button" class="btn" data-copy>Copy</button>${sh.phone ? `<a class="btn p" target="_blank" href="${waLink(sh.phone, text)}">Send on WhatsApp</a>` : ''}`});
  m.form.querySelector('[data-copy]').onclick = () => { navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast('Copy failed - select the text', true)); };
}
async function pageShops() {
  const list = await api('GET', '/api/platform/shops');
  const t = todayStr(), soon = new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
  const expired = sh => sh.expires_on && sh.expires_on < t;
  const act = list.filter(x => x.status === 'active' && !expired(x)).length;
  main.innerHTML = `<h2>Shops</h2><div class="row"><button class="btn p" id="snew">+ Add shop</button><input class="grow" id="sq" placeholder="Search shop, code, owner, phone, city"><a class="btn" href="/api/platform/backup-all">Download all shops</a><button class="btn" id="srestore">Restore all</button></div>
    <div class="kpis">${kpi('Total shops', list.length, 'each with its own database', 'shops', 'hero')}${kpi('Active', act, 'can sign in now', 'trend')}
    ${kpi('Paused / expired', list.length - act, 'cannot sign in', 'alert', list.length - act ? 't-red' : '')}${kpi('Expiring in 7 days', list.filter(x => x.expires_on && x.expires_on >= t && x.expires_on <= soon).length, 'renew soon', 'calendar', 't-amber')}
    ${kpi('Sales this month', shortMoney(list.reduce((a, x) => a + x.sales_month, 0)), list.reduce((a, x) => a + x.bills_month, 0) + ' bills across shops', 'sales', 't-blue')}</div>
    <div class="card tw" id="slist"></div>`;
  const draw = () => {
    const q = $('#sq').value.toLowerCase();
    const rowsHtml = list.filter(x => !q || [x.name, x.slug, x.owner_name, x.phone, x.city].join(' ').toLowerCase().includes(q)).map(x => {
      const st = x.status !== 'active' ? ['x', 'Paused'] : expired(x) ? ['x', 'Expired'] : ['', 'Active'];
      return `<tr><td><b>${esc(x.name)}</b><br><span class="sm mute">${esc(x.slug)}</span></td><td>${esc(x.owner_name || '—')}<br><span class="sm mute">${esc(x.phone || '')}</span></td><td>${esc(x.city || '—')}</td>
        <td class="r">${x.users}</td><td class="r">${x.products}</td><td class="r">${x.bills_month}<br><span class="sm mute">${shortMoney(x.sales_month)}</span></td><td class="nw">${x.last_sale ? esc(x.last_sale.slice(0, 10)) : '<span class="mute">never</span>'}</td>
        <td class="nw">${x.expires_on ? `<span class="${expired(x) ? 'low' : x.expires_on <= soon ? 'warn' : ''}">${esc(x.expires_on)}</span>` : '<span class="mute">No expiry</span>'}</td><td><span class="pill ${st[0]}">${st[1]}</span></td>
        <td class="r nw"><button class="btn sm ${x.status === 'active' ? '' : 'p'}" data-tog="${x.id}">${x.status === 'active' ? 'Pause' : 'Activate'}</button> ${more(`<button data-ed="${x.id}">Edit details / expiry</button><button data-pw="${x.id}">Reset password</button><a href="/api/platform/shops/${x.id}/backup">Download backup</a><button data-rs="${x.id}">Restore from backup</button><button class="d" data-del="${x.id}">Delete shop</button>`)}</td></tr>`; }).join('');
    $('#slist').innerHTML = table(['Shop', 'Owner', 'City', ['Users', 'r'], ['Products', 'r'], ['Bills (month)', 'r'], 'Last sale', 'Access till', 'Status', ''], rowsHtml, list.length ? 'No shops match.' : 'No shops yet. Click “Add shop” to create the first one.');
    const on = (k, fn) => $('#slist').querySelectorAll(`[data-${k}]`).forEach(b => b.onclick = () => fn(list.find(x => x.id == b.dataset[k])));
    on('tog', guard(async x => { const to = x.status === 'active' ? 'suspended' : 'active';
      if (to === 'suspended' && !await ask(`Pause ${x.name}?`, 'Its users will be signed out and cannot sign in until you activate it again. Data is kept.', {danger: 1, label: 'Pause'})) return;
      await api('PUT', '/api/platform/shops/' + x.id, {status: to}); toast(x.name + (to === 'active' ? ' activated' : ' paused')); route(); }));
    on('ed', editShop);
    on('pw', async x => { const users = await api('GET', `/api/platform/shops/${x.id}/users`); const pw = genPass();
      modal('Reset password · ' + x.name, `<div class="form">${sel('username', 'User', users.map(u => [u.username, `${u.username} (${u.role}${u.active ? '' : ', disabled'})`]), (users.find(u => u.role === 'admin') || {}).username, 'full')}${fld('password', 'New password', pw, 'text', 'required minlength="6"', 'full')}</div>`,
        async d => { const r = await api('POST', `/api/platform/shops/${x.id}/reset-password`, d); toast('Password reset'); shareCreds(x, r.username, d.password); }, {label: 'Reset password'}); });
    on('del', x => modal('Delete ' + x.name, `<p>The shop disappears from the platform and nobody can sign in to it. Its database file is kept on the server (not merged anywhere) so it can be restored by support.</p><p class="mute">Tip: download a backup first.</p>${fld('confirm', `Type <b>${esc(x.slug)}</b> to confirm`, '', 'text', 'required autocomplete="off"')}`,
      async d => { await api('DELETE', '/api/platform/shops/' + x.id, d); toast('Shop deleted'); route(); }, {label: 'Delete shop'}));
  };
  const editShop = x => modal('Edit · ' + x.name, `<div class="form">${fld('name', 'Shop name *', x.name, 'text', 'required', 'full')}${fld('owner_name', 'Owner name', x.owner_name)}${fld('phone', 'Owner phone', x.phone, 'tel')}${fld('email', 'Email', x.email, 'email')}${fld('city', 'City', x.city)}
    ${fld('expires_on', 'Access till (empty = no expiry)', x.expires_on, 'date')}<div><label>Quick extend</label><div style="display:flex;gap:6px"><button type="button" class="btn sm" data-ext="30">+1 month</button><button type="button" class="btn sm" data-ext="365">+1 year</button></div></div>
    ${fld('notes', 'Notes (plan, payment…)', x.notes, 'text', '', 'full')}</div><p class="mute sm">Shop code <b>${esc(x.slug)}</b> cannot be changed.</p>`,
    async d => { await api('PUT', '/api/platform/shops/' + x.id, d); toast('Saved'); route(); });
  $('#sq').oninput = draw; draw();
  const upload = async (url, file) => { const fd = new FormData(); fd.append('file', file);
    const r = await fetch(url, {method: 'POST', body: fd}); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'Error ' + r.status); return j; };
  $('#srestore').onclick = () => modal('Restore all shops', `<p>Upload a zip made with <b>Download all shops</b>. It replaces the shop list and every shop's data with the backup.</p>
    <p class="mute">Use this after the server was reset. Shops created after that backup will be removed.</p><input type="file" name="f" accept=".zip,application/zip" required>`,
    async (d, form) => { const f = form.f.files[0]; if (!f) throw new Error('Choose the zip file'); const r = await upload('/api/platform/restore-all', f); toast(`Restored ${r.shops} shops`); route(); }, {label: 'Restore'});
  $('#slist').addEventListener('click', e => { const b = e.target.closest('[data-rs]'); if (!b) return; const x = list.find(y => y.id == b.dataset.rs);
    modal('Restore ' + x.name, `<p>Upload a <b>.db</b> backup of this shop (from <i>Download backup</i>). It replaces this shop's current data.</p><input type="file" name="f" accept=".db" required>`,
      async (d, form) => { const f = form.f.files[0]; if (!f) throw new Error('Choose the .db file'); await upload(`/api/platform/shops/${x.id}/restore`, f); toast(x.name + ' restored'); route(); }, {label: 'Restore'}); });
  $('#snew').onclick = () => {
    const pw = genPass();
    const {form} = modal('Add shop', `<div class="form">${fld('name', 'Shop name *', '', 'text', 'required placeholder="e.g. Sharma Kirana Store"', 'full')}
      ${fld('slug', 'Shop code * (used to sign in)', '', 'text', 'required pattern="[a-z0-9][a-z0-9-]{2,29}" placeholder="sharma-kirana"')}${fld('city', 'City', '')}
      ${fld('owner_name', 'Owner name', '')}${fld('phone', 'Owner phone (WhatsApp)', '', 'tel')}${fld('email', 'Owner email', '', 'email', '', 'full')}
      ${fld('admin_username', 'Shop admin username *', 'owner', 'text', 'required minlength="3"')}${fld('admin_password', 'Shop admin password *', pw, 'text', 'required minlength="6"')}
      ${fld('expires_on', 'Access till (empty = no expiry)', '', 'date')}${sel('sample', 'Start with', [['0', 'Empty shop'], ['1', 'Sample products (demo)']], '0')}</div>
      <p class="mute sm">A new, separate database is created for this shop. Nothing is shared with other shops.</p>`,
      async d => { const r = await api('POST', '/api/platform/shops', d); toast('Shop created'); await route(); shareCreds({slug: r.slug, name: d.name, phone: d.phone}, r.admin_username, d.admin_password); }, {label: 'Create shop'});
    let touched = false;
    form.slug.oninput = () => { touched = true; form.slug.value = form.slug.value.toLowerCase().replace(/[^a-z0-9-]/g, ''); };
    form.name.oninput = () => { if (!touched) form.slug.value = slugify(form.name.value); };
  };
}
document.addEventListener('click', e => {  // "+1 month / +1 year" buttons in the shop edit dialog
  const b = e.target.closest('[data-ext]'); if (!b) return; const f = b.closest('form').expires_on;
  const base = f.value && f.value > todayStr() ? new Date(f.value + 'T00:00') : new Date(); base.setDate(base.getDate() + +b.dataset.ext); f.value = base.toISOString().slice(0, 10);
});
async function pagePAudit() {
  const list = await api('GET', '/api/platform/audit');
  main.innerHTML = `<h2>Activity log</h2><div class="card tw">${table(['Time', 'User', 'Action', 'Detail'], list.map(a => `<tr><td class="nw">${esc(a.ts)}</td><td>${esc(a.user)}</td><td>${esc(a.action)}</td><td class="mute">${esc(a.detail)}</td></tr>`).join(''))}</div>`;
}
async function pageAccount() {
  main.innerHTML = `<h2>My account</h2><div class="grid g2"><form class="card" id="pf"><b>Change password</b><div class="form" style="margin-top:10px">
    <div class="full"><label>Email</label><input value="${esc(ME.user)}" disabled></div>${fld('old', 'Current password', '', 'password', 'required autocomplete="current-password"', 'full')}${fld('new', 'New password (min 8)', '', 'password', 'required minlength="8" autocomplete="new-password"', 'full')}</div>
    <div class="acts"><button class="btn p">Change password</button></div></form>
    <div class="card"><b>How shops sign in</b><p class="mute">Shop staff open this website, enter their <b>shop code</b>, username and password. You can send a direct link like <code>${esc(location.origin)}/?shop=CODE</code> so the code is filled in.</p></div></div>`;
  $('#pf').onsubmit = guard(async e => { e.preventDefault(); await api('POST', '/api/platform/password', {old: e.target.old.value, new: e.target.new.value}); e.target.reset(); toast('Password changed'); });
}

const HELP = [
  {who: 'cashier', en: ['Make a bill', ['Open "Billing & Invoices".', 'Tap the items the customer is buying, or scan their barcode.', 'Use − and + to change how many.', 'Choose how the customer pays: Cash, UPI, Card or Udhaar.', 'Press "Save bill". You can print it or send it on WhatsApp.']],
   hi: ['बिल बनाएं', ['"बिलिंग" खोलें।', 'ग्राहक जो सामान ले रहा है उसे दबाएं या बारकोड स्कैन करें।', 'मात्रा बदलने के लिए − और + दबाएं।', 'ग्राहक कैसे पैसे दे रहा है चुनें: नकद, UPI, कार्ड या उधार।', '"बिल सेव करें" दबाएं। आप बिल प्रिंट कर सकते हैं या WhatsApp पर भेज सकते हैं।']], go: 'pos'},
  {who: 'cashier', en: ['Sell something that is not in the list', ['In "Billing & Invoices", press "Loose / other item".', 'Write its name and price.', 'Press "Add to bill".']],
   hi: ['जो सामान लिस्ट में नहीं है उसे बेचें', ['"बिलिंग" में "खुला / दूसरा सामान" दबाएं।', 'उसका नाम और दाम लिखें।', '"बिल में जोड़ें" दबाएं।']], go: 'pos'},
  {who: 'cashier', en: ['Give udhaar (credit)', ['Make the bill as usual.', 'Choose the customer (or press + to add a new one).', 'Choose "Udhaar" as payment. If they pay a part now, write it in "Paid now".', 'Save the bill. The rest is added to their udhaar.']],
   hi: ['उधार दें', ['हमेशा की तरह बिल बनाएं।', 'ग्राहक चुनें (नया हो तो + दबाकर जोड़ें)।', 'भुगतान में "उधार" चुनें। अगर कुछ पैसे अभी दिए हैं तो "अभी दिए" में लिखें।', 'बिल सेव करें। बाकी पैसा उनके उधार में जुड़ जाएगा।']], go: 'pos'},
  {who: 'cashier', en: ['Collect udhaar', ['Open "Customers".', 'Find the customer and press "Take payment".', 'Write how much they paid and press Save.']],
   hi: ['उधार वसूलें', ['"ग्राहक" खोलें।', 'ग्राहक ढूंढें और "पैसे लें" दबाएं।', 'कितने पैसे दिए वो लिखें और सेव करें।']], go: 'customers'},
  {who: 'manager', en: ['Add a new product', ['Open "Products" and press "+ Add product".', 'Write the name and selling price. Buying price and stock are optional.', 'Press Save.']],
   hi: ['नया सामान जोड़ें', ['"सामान" खोलें और "+ सामान जोड़ें" दबाएं।', 'नाम और बिक्री दाम लिखें। खरीद दाम और स्टॉक ज़रूरी नहीं।', 'सेव करें।']], go: 'products'},
  {who: 'manager', en: ['Stock arrived from supplier', ['Open "Purchases" and press "+ Stock arrived".', 'Choose the supplier.', 'Type each item and how many came, with the buying price.', 'Press Save. The stock goes up by itself.']],
   hi: ['सप्लायर से सामान आया', ['"खरीदारी" खोलें और "+ सामान आया" दबाएं।', 'सप्लायर चुनें।', 'हर सामान का नाम, कितना आया और खरीद दाम लिखें।', 'सेव करें। स्टॉक अपने आप बढ़ जाएगा।']], go: 'purchases'},
  {who: 'manager', en: ['Customer returned an item', ['Open "Sales & Returns" and find the bill.', 'Press ••• then "Return items".', 'Write how many came back and how you gave the money back.', 'Press Save.']],
   hi: ['ग्राहक ने सामान लौटाया', ['"बिक्री और वापसी" खोलें और बिल ढूंढें।', '••• दबाएं फिर "सामान वापसी"।', 'कितना लौटाया और पैसे कैसे वापस दिए, लिखें।', 'सेव करें।']], go: 'sales'},
  {who: 'cashier', en: ['Start and close the day', ['Morning: open "Cash Box", write the cash in the box and press "Start the day".', 'Night: count the cash and write it in "Cash in box now".', 'The app shows if any cash is short or extra. Press "Close the day".']],
   hi: ['दिन शुरू और बंद करें', ['सुबह: "गल्ला" खोलें, गल्ले में जितना नकद है लिखें और "दिन शुरू करें" दबाएं।', 'रात: नकद गिनें और "अभी गल्ले में नकद" में लिखें।', 'ऐप बताएगा कि नकद कम है या ज़्यादा। "दिन बंद करें" दबाएं।']], go: 'register'},
  {who: 'admin', en: ['Add an employee', ['Open "Employees" and press "+ Add employee".', 'Give a username and password.', 'Choose "Cashier" if they should only make bills.', 'Tell them your shop name, their username and password.']],
   hi: ['स्टाफ जोड़ें', ['"कर्मचारी" खोलें और "+ कर्मचारी जोड़ें" दबाएं।', 'यूज़रनेम और पासवर्ड दें।', 'सिर्फ़ बिल बनाना हो तो "कैशियर" चुनें।', 'उन्हें दुकान का नाम, यूज़रनेम और पासवर्ड बताएं।']], go: 'users'},
  {who: 'manager', en: ['See profit and sales', ['Open "Reports & Analytics".', 'Pick a report, for example "Profit & Loss".', 'Pick the dates.']],
   hi: ['मुनाफ़ा और बिक्री देखें', ['"रिपोर्ट और विश्लेषण" खोलें।', 'रिपोर्ट चुनें, जैसे "मुनाफ़ा-नुकसान"।', 'तारीख चुनें।']], go: 'reports'},
];
async function pageHelp() {
  const hi = LANG.get() === 'hi';
  const list = ME.platform ? [] : HELP.filter(h => can(h.who));
  main.innerHTML = `<h2>Help</h2>
    <div class="card" style="margin-bottom:14px"><b class="nt">${hi ? 'भाषा / Language' : 'Language / भाषा'}</b><div class="seg" style="grid-template-columns:1fr 1fr;margin-top:8px"><button type="button" data-l="en" class="${hi ? '' : 'on'}">English</button><button type="button" data-l="hi" class="${hi ? 'on' : ''}">हिंदी</button></div></div>
    ${ME.platform ? `<div class="card nt"><b>${hi ? 'दुकान कैसे जोड़ें' : 'How to add a shop'}</b><ol class="steps">${(hi ? ['"दुकानें" खोलें और "+ दुकान जोड़ें" दबाएं।', 'दुकान का नाम, मालिक का फ़ोन, यूज़रनेम और पासवर्ड लिखें।', '"Create shop" दबाएं, फिर लॉगिन की जानकारी WhatsApp पर भेजें।']
      : ['Open "Shops" and press "+ Add shop".', "Write the shop name, the owner's phone, a username and password.", 'Press "Create shop", then send the login details on WhatsApp.']).map(x => `<li>${esc(x)}</li>`).join('')}</ol></div>` : ''}
    <div class="grid g2">${list.map(h => { const [t, steps] = hi ? h.hi : h.en; return `<div class="card nt"><b>${esc(t)}</b><ol class="steps">${steps.map(x => `<li>${esc(x)}</li>`).join('')}</ol><div class="acts" style="justify-content:flex-start"><a class="btn sm p" href="#${h.go}">${hi ? 'यहाँ जाएं →' : 'Go there →'}</a></div></div>`; }).join('')}</div>
    <p class="mute nt" style="margin-top:16px">${hi ? 'अभी भी परेशानी? अपने दुकान मालिक से संपर्क करें।' : 'Still stuck? Ask your shop owner.'}</p>`;
  main.querySelectorAll('[data-l]').forEach(b => b.onclick = () => LANG.set(b.dataset.l));
}

const PAGE = {orders: pageOrders, categories: pageCategories, help: pageHelp, shops: pageShops, paudit: pagePAudit, paccount: pageAccount, dashboard: pageDashboard, pos: pagePOS, products: pageProducts, purchases: pagePurchases, sales: pageSales, register: pageRegister,
  customers: partyPage('customers', 'Customer', 'Receive payment'), suppliers: partyPage('suppliers', 'Supplier', 'Pay supplier'),
  stock: pageStock, godowns: pageGodowns, expenses: pageExpenses, reports: pageReports, users: pageUsers, activity: pageActivity, settings: pageSettings};

(async () => {
  const slow = setTimeout(() => { const p = $('#boot p'); if (p) p.textContent = 'Waking up the server, this can take up to a minute…'; }, 4000);
  try { await start(); } catch (e) { showLogin(); } finally { clearTimeout(slow); }
})();
