/* Grocery ERP front-end (vanilla JS) */
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const money = n => '₹' + Number(n || 0).toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const qtyf = n => Number(Number(n || 0).toFixed(3)).toString();
const r2 = n => Math.round((Number(n) + 1e-9) * 100) / 100;
const todayStr = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const monthStart = () => todayStr().slice(0, 8) + '01';
const main = $('#main');
const N = n => document.querySelector('#main [name="' + n + '"]');
let ME = {}, CFG = {};
const RANK = {cashier: 1, manager: 2, admin: 3};
const can = r => (RANK[ME.role] || 0) >= RANK[r];

let ROUTE_SEQ = 0;  // bumped on every page change; GET responses for an old page are dropped
async function api(method, url, body) {
  const seq = ROUTE_SEQ;
  const r = await fetch(url, {method, headers: {'Content-Type': 'application/json'}, body: body ? JSON.stringify(body) : undefined});
  let data = {};
  try { data = await r.json(); } catch (e) {}
  if (r.status === 401 && url !== '/api/login') { showLogin(); throw new Error('Please sign in'); }
  if (!r.ok) throw new Error(data.error || (r.status >= 502 ? 'Server is not responding right now, please try again in a minute' : 'Error ' + r.status));
  if (method === 'GET' && seq !== ROUTE_SEQ) throw new Error('stale');
  return data;
}
function toast(msg, err) {
  if (msg === 'stale') return;
  const d = document.createElement('div');
  if (err) d.className = 'e';
  d.textContent = msg;
  $('#toast').appendChild(d);
  setTimeout(() => d.remove(), err ? 5000 : 2800);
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
  ov.innerHTML = `<form class="modal ${opts.wide ? 'w' : ''}" novalidate><h3>${esc(title)}</h3>${body}<div class="err"></div>
    <div class="acts">${opts.extra || ''}<button type="button" class="btn" data-x>${onSave ? 'Cancel' : 'Close'}</button>${onSave ? `<button class="btn p">${opts.label || 'Save'}</button>` : ''}</div></form>`;
  document.body.appendChild(ov);
  const form = ov.querySelector('form');
  const close = () => ov.remove();
  form.querySelector('[data-x]').onclick = close;
  ov.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  form.onsubmit = async e => {
    e.preventDefault();
    if (!onSave) return close();
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const btn = form.querySelector('.btn.p');
    btn.disabled = true;
    try {
      const fd = {};
      new FormData(form).forEach((v, k) => { fd[k] = v; });
      await onSave(fd, form);
      close();
    } catch (er) { form.querySelector('.err').textContent = er.message; btn.disabled = false; }
  };
  const first = form.querySelector('input:not([type=hidden]):not([type=checkbox]),select');
  if (first && !opts.nofocus) first.focus();
  return {close, form};
}
const fld = (name, label, val = '', type = 'text', extra = '', cls = '') =>
  `<div class="${cls}"><label>${label}</label><input name="${name}" type="${type}" value="${esc(val)}" ${extra}></div>`;
const sel = (name, label, opts, val, cls = '') =>
  `<div class="${cls}">${label ? `<label>${label}</label>` : ''}<select name="${name}">${opts.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}</select></div>`;
const table = (cols, body, empty = 'Nothing here yet.') => `<table><tr>${cols.map(c => { const [t, cl] = Array.isArray(c) ? c : [c, '']; return `<th class="${cl}">${t}</th>`; }).join('')}</tr>${body}</table>` + (body ? '' : `<p class="mute">${empty}</p>`);
function tabs(el, list, active) {
  el.innerHTML = `<div class="tabs">${list.map(([k, t]) => `<button class="tab" data-t="${k}">${t}</button>`).join('')}</div><div class="tabbody"></div>`;
  const go = k => { el.querySelectorAll('.tab').forEach(b => b.classList.toggle('on', b.dataset.t === k)); const t = list.find(x => x[0] === k); guard(() => t[2](el.querySelector('.tabbody')))(); };
  el.querySelectorAll('.tab').forEach(b => b.onclick = () => go(b.dataset.t));
  go(active || list[0][0]);
}
function downloadCSV(name, rowsArr) {
  const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  const csv = '﻿' + rowsArr.map(r => r.map(q).join(',')).join('\n');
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
  const w = window.open('', '_blank');
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font-family:Arial,sans-serif;font-size:13px;margin:16px}table{width:100%;border-collapse:collapse}th,td{border-bottom:1px solid #ccc;padding:4px 6px;text-align:left}.r{text-align:right}h2,p{margin:4px 0}</style></head><body><h2>${esc(CFG.shop_name || '')}</h2><p>${esc(title)}</p>${html}<script>window.print()<\/script></body></html>`);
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
  ['Sell'], ['dashboard', 'Dashboard', 'manager'], ['pos', 'Billing (POS)', 'cashier'], ['sales', 'Sales & Returns', 'cashier'], ['register', 'Cash register', 'cashier'],
  ['Inventory'], ['products', 'Products', 'manager'], ['stock', 'Stock', 'manager'], ['purchases', 'Purchases', 'manager'],
  ['Parties'], ['customers', 'Customers', 'cashier'], ['suppliers', 'Suppliers', 'manager'],
  ['Accounts'], ['expenses', 'Expenses', 'manager'], ['reports', 'Reports', 'manager'],
  ['Admin'], ['users', 'Users', 'admin'], ['activity', 'Activity log', 'admin'], ['settings', 'Settings', 'cashier'],
];
const visiblePages = () => PAGES.filter(p => p.length === 1 || can(p[2]));

function showLogin() { $('#app').style.display = 'none'; $('#login').style.display = 'flex'; $('#lp').focus(); }
$('#loginForm').onsubmit = async e => {
  e.preventDefault();
  const btn = $('#loginForm button'), slow = setTimeout(() => { $('#le').textContent = 'Waking up the server, this can take up to a minute…'; }, 4000);
  btn.disabled = true; btn.textContent = 'Signing in…'; $('#le').textContent = '';
  try {
    await api('POST', '/api/login', {username: $('#lu').value, password: $('#lp').value});
    $('#le').textContent = ''; $('#lp').value = '';
    start();
  } catch (er) { $('#le').textContent = er.message; }
  finally { clearTimeout(slow); btn.disabled = false; btn.textContent = 'Sign in'; }
};
async function start() {
  [ME, CFG] = await Promise.all([api('GET', '/api/me'), api('GET', '/api/settings')]);
  $('#login').style.display = 'none'; $('#app').style.display = 'flex';
  const vp = visiblePages().filter((p, i, a) => p.length > 1 || (a[i + 1] && a[i + 1].length > 1));
  $('#nav').innerHTML = `<h1>🛒 ${esc(CFG.shop_name || 'Grocery ERP')}</h1>` + vp.map(p => p.length === 1 ? `<div class="sec">${p[0]}</div>` : `<a data-p="${p[0]}" href="#${p[0]}">${p[1]}</a>`).join('') +
    `<div class="sp"></div><div class="who">${esc(ME.name || ME.user)} · ${esc(ME.role)}</div><a id="logout">Sign out</a>`;
  $('#logout').onclick = async () => { await api('POST', '/api/logout'); showLogin(); };
  route();
}
async function route() {
  ROUTE_SEQ++;
  const p = (location.hash || '').slice(1);
  const ok = visiblePages().filter(x => x.length > 1);
  const page = ok.find(x => x[0] === p) ? p : (can('manager') ? 'dashboard' : 'pos');
  document.querySelectorAll('nav a[data-p]').forEach(a => a.classList.toggle('on', a.dataset.p === page));
  main.innerHTML = '<p class="mute">Loading…</p>';
  try { await PAGE[page](); } catch (e) { if (e.message !== 'Please sign in' && e.message !== 'stale') main.innerHTML = `<p class="low">${esc(e.message)}</p>`; }
}
window.addEventListener('hashchange', route);

/* ---------- dashboard ---------- */
async function pageDashboard() {
  const d = await api('GET', '/api/dashboard');
  const max = Math.max(1, ...d.last14.map(x => x.total));
  const modes = d.today_modes.map(m => `<div class="tot"><span>${esc(m.mode.toUpperCase())}</span><span>${money(m.v)}</span></div>`).join('') +
    (d.today_credit ? `<div class="tot"><span>CREDIT (udhaar)</span><span class="warn">${money(d.today_credit)}</span></div>` : '');
  main.innerHTML = `<h2>Dashboard</h2>
  ${d.register ? '' : `<div class="note">Cash register is not open today. <a href="#register">Open register</a></div>`}
  <div class="grid g4">
    <div class="card tile"><div class="l">Today's sales</div><div class="v">${money(d.today_sales.v)}</div><div class="s">${d.today_sales.n} invoices</div></div>
    <div class="card tile"><div class="l">This month</div><div class="v">${money(d.month_sales.v)}</div><div class="s">${d.month_sales.n} invoices · returns ${money(d.month_returns)}</div></div>
    <div class="card tile"><div class="l">Gross profit (month)</div><div class="v">${money(d.month_profit)}</div><div class="s">Expenses ${money(d.month_expenses)}</div></div>
    <div class="card tile"><div class="l">Net profit (month)</div><div class="v ${d.month_net_profit < 0 ? 'low' : ''}">${money(d.month_net_profit)}</div><div class="s">after expenses</div></div>
    <div class="card tile"><div class="l">Stock value (at cost)</div><div class="v">${money(d.stock_value)}</div><div class="s">${d.low_stock_count} ${d.low_stock_count === 1 ? 'item' : 'items'} low · ${d.open_pos} open POs</div></div>
    <div class="card tile"><div class="l">Customers owe you</div><div class="v">${money(d.customer_dues)}</div><div class="s">You owe suppliers: ${money(d.supplier_dues)}</div></div>
  </div><br>
  <div class="grid g2">
    <div class="card"><b>Last 14 days</b><div class="bar">${d.last14.map(x => `<div title="${x.date}: ${money(x.total)}"><i style="height:${Math.round(x.total / max * 100)}%"></i>${x.date.slice(8)}</div>`).join('')}</div></div>
    <div class="card"><b>Today's collection</b><div style="margin-top:8px">${modes || '<p class="mute">No sales yet today</p>'}</div></div>
    <div class="card"><b>Top products this month</b><table>${d.top_products.map(p => `<tr><td>${esc(p.name)}</td><td class="r mute">${qtyf(p.qty)}</td><td class="r">${money(p.amount)}</td></tr>`).join('') || '<tr><td class="mute">No sales yet</td></tr>'}</table></div>
    <div class="card"><b>Low stock</b> ${d.low_stock.length ? '<button class="btn sm" style="float:right" id="dpo">Create purchase order</button>' : ''}<table>${d.low_stock.map(p => `<tr><td>${esc(p.name)}</td><td class="r low">${qtyf(p.stock)} ${esc(p.unit)}</td><td class="r mute">min ${qtyf(p.reorder)}</td></tr>`).join('') || '<tr><td class="mute">All good</td></tr>'}</table></div>
    <div class="card"><b>Expiring within 30 days</b><table>${d.expiring.map(p => `<tr><td>${esc(p.name)}</td><td class="r warn">${esc(p.expiry)}</td><td class="r mute">${qtyf(p.stock)}</td></tr>`).join('') || '<tr><td class="mute">Nothing expiring soon</td></tr>'}</table></div>
    <div class="card"><b>Top udhaar (customer dues)</b><table>${d.top_debtors.map(c => `<tr><td>${esc(c.name)}</td><td class="r warn">${money(c.balance)}</td><td class="r">${c.phone ? `<a class="btn sm" target="_blank" href="${waLink(c.phone, `Namaste ${c.name}, ${CFG.shop_name} par aapka ${money(c.balance)} baaki hai. Kripya jald bhugtan karein. Dhanyavaad!`)}">WhatsApp</a>` : ''}</td></tr>`).join('') || '<tr><td class="mute">No dues</td></tr>'}</table></div>
  </div>`;
  if ($('#dpo')) $('#dpo').onclick = guard(() => poForm(true));
}

/* ---------- products ---------- */
const UNITS = ['pcs', 'pack', 'kg', 'g', 'l', 'ml', 'dozen', 'box', 'bottle'];
const GSTS = [0, 5, 12, 18, 28];
const PCOLS = ['sku', 'barcode', 'name', 'brand', 'category', 'unit', 'mrp', 'cost', 'price', 'gst', 'hsn', 'reorder', 'expiry', 'stock'];
let PRODUCTS = [];
async function pageProducts() {
  main.innerHTML = `<h2>Products</h2><div class="row"><input class="grow" id="pq" placeholder="Search name / SKU / barcode / category / brand"><select id="pcat" style="width:auto"><option value="">All categories</option></select><label class="chk"><input type="checkbox" id="plow"> Low stock only</label>
    <button class="btn p" id="padd">+ Add product</button><button class="btn" id="pimp">Import CSV</button><button class="btn" id="pexp">Export CSV</button><button class="btn" id="plab">Print labels</button></div><div class="card tw" id="plist"></div>`;
  $('#padd').onclick = () => productForm();
  $('#pq').oninput = renderProducts; $('#pcat').onchange = renderProducts; $('#plow').onchange = loadProducts;
  $('#pexp').onclick = () => downloadCSV('products.csv', [PCOLS, ...PRODUCTS.map(p => PCOLS.map(c => p[c]))]);
  $('#pimp').onclick = importProducts;
  $('#plab').onclick = labelsForm;
  await loadProducts();
}
const loadProducts = guard(async () => {
  PRODUCTS = await api('GET', '/api/products' + ($('#plow') && $('#plow').checked ? '?low=1' : ''));
  const cats = [...new Set(PRODUCTS.map(x => x.category).filter(Boolean))].sort();
  const cur = $('#pcat').value;
  $('#pcat').innerHTML = '<option value="">All categories</option>' + cats.map(c => `<option ${c === cur ? 'selected' : ''}>${esc(c)}</option>`).join('');
  renderProducts();
});
function renderProducts() {
  const q = $('#pq').value.trim().toLowerCase(), cat = $('#pcat').value;
  const list = PRODUCTS.filter(p => (!cat || p.category === cat) && (!q || [p.name, p.sku, p.barcode, p.category, p.brand].join(' ').toLowerCase().includes(q)));
  $('#plist').innerHTML = table([`<input type="checkbox" id="pall">`, 'Name', 'SKU', 'Category', ['Stock', 'r'], ['Cost', 'r'], ['Price', 'r'], ['MRP', 'r'], ['Margin', 'r'], ['GST', 'r'], 'HSN', 'Expiry', ''],
    list.map(p => { const ex = p.price ? p.price / (1 + p.gst / 100) : 0; const mg = ex ? ((ex - p.cost) / ex * 100) : 0;
      return `<tr><td><input type="checkbox" class="psel" value="${p.id}"></td><td>${esc(p.name)}${p.brand ? `<br><span class="mute sm">${esc(p.brand)}</span>` : ''}</td><td class="mute">${esc(p.sku)}${p.barcode ? `<br><span class="sm">${esc(p.barcode)}</span>` : ''}</td><td>${esc(p.category)}</td>
    <td class="r ${p.stock <= p.reorder ? 'low' : ''}">${qtyf(p.stock)} ${esc(p.unit)}</td><td class="r">${money(p.cost)}</td><td class="r">${money(p.price)}</td><td class="r mute">${money(p.mrp)}</td><td class="r ${mg < 5 ? 'warn' : ''}">${mg.toFixed(1)}%</td><td class="r">${qtyf(p.gst)}%</td><td class="mute">${esc(p.hsn)}</td><td>${esc(p.expiry)}</td>
    <td class="r nw"><button class="btn sm" onclick="productForm(${p.id})">Edit</button> <button class="btn sm" onclick="adjustForm(${p.id})">Adjust</button> <button class="btn sm" onclick="productHistory(${p.id})">History</button> <button class="btn sm d" onclick="delProduct(${p.id})">Delete</button></td></tr>`; }).join(''), 'No products found.');
  $('#pall').onchange = e => $('#plist').querySelectorAll('.psel').forEach(c => c.checked = e.target.checked);
}
window.productForm = async id => {
  if (!PRODUCTS.length) PRODUCTS = await api('GET', '/api/products');
  const p = id ? PRODUCTS.find(x => x.id === id) : {gst: 5, unit: 'pcs'};
  modal(id ? 'Edit product' : 'New product', `<div class="form">
    ${fld('name', 'Name *', p.name, 'text', 'required', 'full')}
    ${fld('sku', 'SKU (auto if empty)', p.sku)}${fld('barcode', 'Barcode', p.barcode)}
    ${fld('brand', 'Brand', p.brand)}${fld('category', 'Category', p.category, 'text', 'list="cats"')}<datalist id="cats">${[...new Set(PRODUCTS.map(x => x.category).filter(Boolean))].map(c => `<option>${esc(c)}</option>`).join('')}</datalist>
    ${sel('unit', 'Unit', UNITS.includes(p.unit) ? UNITS : [p.unit, ...UNITS], p.unit)}${fld('hsn', 'HSN code', p.hsn)}
    ${fld('mrp', 'MRP', p.mrp, 'number', 'step="0.01" min="0"')}${fld('cost', 'Cost price', p.cost, 'number', 'step="0.01" min="0"')}
    ${fld('price', 'Selling price (incl. GST) *', p.price, 'number', 'step="0.01" min="0" required')}${sel('gst', 'GST %', GSTS, p.gst)}
    ${fld('reorder', 'Reorder level', p.reorder, 'number', 'step="any" min="0"')}${fld('expiry', 'Expiry date', p.expiry, 'date')}
    ${id ? '' : fld('stock', 'Opening stock', 0, 'number', 'step="any" min="0"')}</div>`,
    async d => { await api(id ? 'PUT' : 'POST', '/api/products' + (id ? '/' + id : ''), d); toast('Product saved'); if ($('#plist')) loadProducts(); });
};
window.delProduct = guard(async id => { if (!confirm('Delete this product? Past invoices are kept.')) return; await api('DELETE', '/api/products/' + id); toast('Deleted'); loadProducts(); });
window.adjustForm = async id => {
  const list = await api('GET', '/api/products');
  modal('Stock adjustment', `<div class="form">${sel('product_id', 'Product', list.map(p => [p.id, `${p.name} (stock ${qtyf(p.stock)})`]), id, 'full')}
    ${fld('change', 'Change (+ add / − remove)', '', 'number', 'step="any" required')}${sel('reason', 'Reason', ['Stock count correction', 'Damaged / wastage', 'Expired', 'Self use', 'Free sample', 'Theft / loss', 'Other'], '')}</div>`,
    async d => { await api('POST', '/api/stock/adjust', d); toast('Stock updated'); route(); });
};
window.productHistory = guard(async id => {
  const p = PRODUCTS.find(x => x.id === id), log = await api('GET', '/api/stock/log?product_id=' + id);
  modal('Stock history · ' + p.name, `<div class="tw" style="max-height:60vh;overflow:auto">${table(['Date', ['Change', 'r'], 'Reason', 'Ref'], log.map(l => `<tr><td>${esc(l.date)}</td><td class="r ${l.change < 0 ? 'low' : ''}">${l.change > 0 ? '+' : ''}${qtyf(l.change)}</td><td>${esc(l.reason)}</td><td class="mute">${esc(l.ref)}</td></tr>`).join(''))}</div>`, null, {wide: true});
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
    if (res.errors.length) alert('Some rows were skipped:\n' + res.errors.join('\n'));
    loadProducts();
  }, {label: 'Import'});
}
function labelsForm() {
  const ids = [...document.querySelectorAll('.psel:checked')].map(c => c.value);
  if (!ids.length) return toast('Tick the products you want labels for', true);
  modal('Print barcode labels', `<p>${ids.length} product(s) selected.</p><div class="form">${fld('copies', 'Copies of each label', 1, 'number', 'min="1" max="100" required')}</div>`,
    async d => openWin(`/print/labels?ids=${ids.join(',')}&copies=${d.copies}`), {label: 'Open labels'});
}

/* ---------- stock ---------- */
async function pageStock() {
  main.innerHTML = '<h2>Stock</h2><div id="stabs"></div>';
  tabs($('#stabs'), [['log', 'Movements', stockLog], ['take', 'Stock take (physical count)', stockTake]]);
}
async function stockLog(el) {
  const log = await api('GET', '/api/stock/log');
  el.innerHTML = `<div class="row"><button class="btn p" onclick="adjustForm()">Adjust stock</button><input class="grow" id="slq" placeholder="Filter by product / reason / ref"></div><div class="card tw" id="slt"></div>`;
  const draw = () => { const q = $('#slq').value.toLowerCase(); $('#slt').innerHTML = table(['Date', 'Product', ['Change', 'r'], 'Reason', 'Ref'], log.filter(l => !q || [l.name, l.reason, l.ref].join(' ').toLowerCase().includes(q)).map(l => `<tr><td>${esc(l.date)}</td><td>${esc(l.name)}</td><td class="r ${l.change < 0 ? 'low' : ''}">${l.change > 0 ? '+' : ''}${qtyf(l.change)}</td><td>${esc(l.reason)}</td><td class="mute">${esc(l.ref)}</td></tr>`).join('')); };
  $('#slq').oninput = draw; draw();
}
async function stockTake(el) {
  const prods = await api('GET', '/api/products');
  const cats = [...new Set(prods.map(p => p.category || '(none)'))].sort();
  el.innerHTML = `<p class="mute">Count the shelf, enter the counted quantity, and save. Leave blank to skip. Differences are logged as "Stock take".</p>
    <div class="row">${sel('stc', '', [['', 'All categories'], ...cats], '')}<input class="grow" id="stq" placeholder="Search"><button class="btn p" id="stsave">Save count</button></div><div class="card tw" id="stt"></div>`;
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
    if (!confirm(`Save counts for ${list.length} product(s)?`)) return;
    const r = await api('POST', '/api/stock/take', {counts: list});
    toast(`${r.changed} product(s) corrected`); route();
  });
}

/* ---------- purchases, POs, purchase returns ---------- */
async function pagePurchases() {
  main.innerHTML = '<h2>Purchases</h2><div id="ptabs"></div>';
  tabs($('#ptabs'), [['pur', 'Purchase bills', purchaseList], ['po', 'Purchase orders', poList], ['ret', 'Returns to supplier', preturnList]]);
}
async function purchaseList(el) {
  const list = await api('GET', '/api/purchases');
  el.innerHTML = `<div class="row"><button class="btn p" id="pnew">+ New purchase</button></div><div class="card tw">${table(['#', 'Date', 'Supplier', 'Bill no', ['Total', 'r'], ['Paid', 'r'], ['Due', 'r'], ''],
    list.map(p => `<tr><td>PUR-${p.id}${p.po_id ? `<br><span class="sm mute">PO-${p.po_id}</span>` : ''}</td><td>${esc(p.date)}</td><td>${esc(p.supplier)}</td><td>${esc(p.bill_no)}</td><td class="r">${money(p.total)}</td><td class="r">${money(p.paid)}</td><td class="r ${p.total - p.paid > 0.005 ? 'warn' : ''}">${money(p.total - p.paid)}</td><td><button class="btn sm" onclick="viewPurchase(${p.id})">View</button></td></tr>`).join(''), 'No purchases yet.')}</div>`;
  $('#pnew').onclick = guard(() => purchaseForm());
}
window.viewPurchase = guard(async id => {
  const p = await api('GET', '/api/purchases/' + id);
  modal('PUR-' + id + ' · ' + p.supplier, `<p class="mute">Date ${esc(p.date)} · Bill ${esc(p.bill_no || '-')} ${p.note ? '· ' + esc(p.note) : ''}</p>${table(['Item', ['Qty', 'r'], ['Cost', 'r'], 'Expiry', ['Amount', 'r']], p.items.map(i => `<tr><td>${esc(i.name)}</td><td class="r">${qtyf(i.qty)} ${esc(i.unit)}</td><td class="r">${money(i.cost)}</td><td>${esc(i.expiry)}</td><td class="r">${money(i.qty * i.cost)}</td></tr>`).join(''))}<p class="r"><b>Total ${money(p.total)}</b> · Paid ${money(p.paid)} (${esc(p.paid_mode)})</p>`, null, {wide: true});
});
/* generic line-items editor used by purchase / PO / supplier return forms */
function lineEditor(form, prods, cols, init) {
  const tbl = form.querySelector('.lines');
  const totalEl = form.querySelector('.ltotal');
  const calc = () => { let t = 0; tbl.querySelectorAll('tr.ln').forEach(tr => { const a = (+tr.querySelector('.lq').value || 0) * (+tr.querySelector('.lc').value || 0); tr.querySelector('.la').textContent = money(a); t += a; }); totalEl.textContent = 'Total ' + money(t); return t; };
  const add = (pre = {}) => {
    const tr = document.createElement('tr'); tr.className = 'ln';
    const prod = pre.product_id ? prods.find(p => p.id === pre.product_id) : null;
    tr.innerHTML = `<td>${productPicker(prods, 'lp', prod)}<div class="sm mute li"></div></td><td><input class="lq" type="number" step="any" min="0" value="${pre.qty ?? ''}"></td><td><input class="lc" type="number" step="0.01" min="0" value="${pre.cost ?? ''}"></td>` +
      (cols.includes('price') ? `<td><input class="lpr" type="number" step="0.01" min="0" placeholder="same"></td><td><input class="lm" type="number" step="0.01" min="0" placeholder="same"></td>` : '') +
      (cols.includes('expiry') ? `<td><input class="le" type="date"></td>` : '') + `<td class="r la">₹0.00</td><td><button type="button" class="btn sm d">✕</button></td>`;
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
    price: tr.querySelector('.lpr') ? tr.querySelector('.lpr').value : '', mrp: tr.querySelector('.lm') ? tr.querySelector('.lm').value : '', expiry: tr.querySelector('.le') ? tr.querySelector('.le').value : ''}))
    .filter(i => i.qty || i.product_id).map(i => { if (!i.product_id) throw new Error('Pick a valid product on every line'); return i; })};
}
const lineHead = cols => `<div class="tw"><table class="lines"><tr><th>Product</th><th style="width:90px">Qty</th><th style="width:100px">Unit cost</th>${cols.includes('price') ? '<th style="width:100px">New sell price</th><th style="width:90px">New MRP</th>' : ''}${cols.includes('expiry') ? '<th style="width:140px">Expiry</th>' : ''}<th class="r" style="width:90px">Amount</th><th></th></tr></table></div>
  <button type="button" class="btn sm ladd">+ Add line</button> <b style="float:right" class="ltotal">Total ₹0.00</b>`;
async function purchaseForm(po) {
  const [sups, prods] = await Promise.all([api('GET', '/api/suppliers'), api('GET', '/api/products')]);
  if (!sups.length) return toast('Add a supplier first', true);
  const cols = ['price', 'expiry'];
  const m = modal(po ? `Receive PO-${po.id} · ${po.supplier}` : 'New purchase', `<div class="form f4">${sel('supplier_id', 'Supplier', sups.map(s => [s.id, s.name]), po ? po.supplier_id : '')}${fld('bill_no', 'Supplier bill no', '')}
    ${fld('date', 'Date', todayStr(), 'date')}${fld('note', 'Note', '')}${fld('paid', 'Amount paid now', 0, 'number', 'step="0.01" min="0"')}${sel('paid_mode', 'Paid by', ['cash', 'upi', 'bank', 'card'], 'cash')}</div><br>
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
  el.innerHTML = `<div class="row"><button class="btn p" id="ponew">+ New purchase order</button><button class="btn" id="polow">PO from low-stock items</button></div><div class="card tw">${table(['PO', 'Date', 'Supplier', 'Expected', ['Lines', 'r'], ['Est. total', 'r'], 'Status', ''],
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
    if (location.hash === '#purchases') route(); else location.hash = '#purchases';
  }, {wide: true, label: 'Create PO', nofocus: true});
  const ed = lineEditor(m.form, prods, [], sug.map(s => ({product_id: s.id, qty: s.suggested, cost: s.cost})));
}
window.receivePO = guard(async id => { const o = await api('GET', '/api/po/' + id); purchaseForm(o); });
window.cancelPO = guard(async id => { if (!confirm('Cancel PO-' + id + '?')) return; await api('POST', `/api/po/${id}/cancel`); toast('PO cancelled'); route(); });
async function preturnList(el) {
  const list = await api('GET', '/api/purchase-returns');
  el.innerHTML = `<div class="row"><button class="btn p" id="prnew">+ Return goods to supplier</button></div><div class="card tw">${table(['Debit note', 'Date', 'Supplier', 'Settlement', ['Amount', 'r'], 'Note', ''],
    list.map(r => `<tr><td>${esc(r.dn_no)}</td><td>${esc(r.date)}</td><td>${esc(r.supplier)}</td><td>${r.refund_mode === 'adjust' ? 'Adjusted in account' : esc(r.refund_mode.toUpperCase()) + ' refund'}</td><td class="r">${money(r.amount)}</td><td class="mute">${esc(r.note)}</td><td><button class="btn sm" onclick="openWin('/print/debit-note/${r.id}')">Print</button></td></tr>`).join(''), 'No returns to suppliers yet.')}</div>`;
  $('#prnew').onclick = guard(async () => {
    const [sups, prods] = await Promise.all([api('GET', '/api/suppliers'), api('GET', '/api/products')]);
    if (!sups.length) return toast('Add a supplier first', true);
    const m = modal('Return goods to supplier', `<div class="form">${sel('supplier_id', 'Supplier', sups.map(s => [s.id, `${s.name} (you owe ${money(s.balance)})`]), '')}${sel('refund_mode', 'Settlement', [['adjust', 'Reduce what I owe (adjust in account)'], ['cash', 'Supplier refunds cash'], ['upi', 'Supplier refunds UPI'], ['bank', 'Supplier refunds bank']], 'adjust')}
      ${fld('note', 'Reason / note', '', 'text', 'placeholder="Damaged, expired, wrong item…"', 'full')}</div><br>${prodDatalist(prods)}${lineHead([])}`, async d => {
      const items = ed.items(); if (!items.length) throw new Error('Add at least one item');
      const r = await api('POST', '/api/purchase-returns', {...d, items});
      toast(r.dn_no + ' saved, stock reduced'); openWin('/print/debit-note/' + r.id); route();
    }, {wide: true, label: 'Save return', nofocus: true});
    const ed = lineEditor(m.form, prods, [], null);
  });
}

/* ---------- sales list & returns ---------- */
async function pageSales() {
  main.innerHTML = '<h2>Sales & Returns</h2><div id="satabs"></div>';
  tabs($('#satabs'), [['inv', 'Invoices', salesList], ...(can('manager') ? [['ret', 'Returns (credit notes)', returnsList]] : [])]);
}
async function salesList(el) {
  el.innerHTML = `<div class="row"><input class="grow" id="sq" placeholder="Invoice no / customer / phone"><input id="sf" type="date" value="${todayStr()}"><input id="st" type="date" value="${todayStr()}"><button class="btn" id="sgo">Filter</button><button class="btn" id="sall">All dates</button></div><div class="card tw" id="slist"></div><p class="mute" id="ssum"></p>`;
  $('#sgo').onclick = loadSales; $('#sq').oninput = loadSales;
  $('#sall').onclick = () => { $('#sf').value = ''; $('#st').value = ''; loadSales(); };
  await loadSales();
}
const loadSales = guard(async () => {
  const list = await api('GET', `/api/sales?q=${encodeURIComponent($('#sq').value)}&from=${$('#sf').value}&to=${$('#st').value}`);
  const ok = list.filter(s => s.status === 'completed');
  $('#ssum').textContent = `${ok.length} invoices · ${money(ok.reduce((a, s) => a + s.total, 0))} total · ${money(ok.reduce((a, s) => a + s.returned, 0))} returned`;
  $('#slist').innerHTML = table(['Invoice', 'Date', 'Customer', 'Cashier', 'Mode', ['Total', 'r'], ['Due', 'r'], 'Status', ''],
    list.map(s => `<tr><td>${esc(s.invoice_no)}</td><td>${esc(s.date)}</td><td>${esc(s.customer || 'Walk-in')}</td><td class="mute">${esc(s.cashier || '')}</td><td>${esc(s.payment_mode)}</td><td class="r">${money(s.total)}${s.returned ? `<br><span class="sm low">−${money(s.returned)} returned</span>` : ''}</td><td class="r ${s.total - s.paid > 0.005 && s.status === 'completed' ? 'warn' : ''}">${s.status === 'completed' ? money(s.total - s.paid) : '-'}</td>
    <td><span class="pill ${s.status === 'cancelled' ? 'x' : ''}">${s.status}</span></td><td class="r nw"><button class="btn sm" onclick="openWin('/invoice/${s.id}')">View</button> <button class="btn sm" onclick="openWin('/invoice/${s.id}?print=1')">Print</button>
    ${s.status === 'completed' && can('manager') ? `<button class="btn sm" onclick="returnForm(${s.id})">Return</button> ${s.returned ? '' : `<button class="btn sm d" onclick="cancelSale(${s.id})">Cancel</button>`}` : ''}</td></tr>`).join(''), 'No invoices for this selection.');
});
window.cancelSale = guard(async id => { if (!confirm('Cancel this invoice? Stock will be restored and any credit reversed.')) return; await api('POST', `/api/sales/${id}/cancel`); toast('Invoice cancelled'); loadSales(); });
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
      $('#csum').textContent = `${shown.length} ${label.toLowerCase()}s · total ${cust ? 'receivable' : 'payable'} ${money(shown.reduce((a, c) => a + Math.max(0, c.balance), 0))}`;
      $('#clist').innerHTML = table(['Name', 'Phone', 'Address', 'GSTIN', ...(cust ? [['Credit limit', 'r'], ['Points', 'r']] : []), [cust ? 'Owes you' : 'You owe', 'r'], ''],
        shown.map(c => `<tr><td>${esc(c.name)}</td><td>${esc(c.phone)}</td><td>${esc(c.address)}</td><td class="mute">${esc(c.gstin)}</td>${cust ? `<td class="r mute">${c.credit_limit ? money(c.credit_limit) : '-'}</td><td class="r">${qtyf(c.points)}</td>` : ''}<td class="r ${c.balance > 0.005 ? 'warn' : c.balance < -0.005 ? 'ok' : ''}">${money(c.balance)}</td>
        <td class="r nw">${c.balance > 0.005 ? `<button class="btn sm p" data-pay="${c.id}">${payLabel}</button> ` : ''}${c.balance > 0.005 && c.phone && cust ? `<a class="btn sm" target="_blank" href="${waLink(c.phone, `Namaste ${c.name}, ${CFG.shop_name} par aapka ${money(c.balance)} baaki hai. Kripya jald bhugtan karein. Dhanyavaad!`)}">Remind</a> ` : ''}<button class="btn sm" data-st="${c.id}">Ledger</button> ${cust ? `<button class="btn sm" data-bills="${c.id}">Bills</button> ` : ''}${mgr ? `<button class="btn sm" data-edit="${c.id}">Edit</button> <button class="btn sm d" data-del="${c.id}">Delete</button>` : ''}</td></tr>`).join(''), `No ${label.toLowerCase()}s found.`);
      const on = (attr, fn) => $('#clist').querySelectorAll(`[data-${attr}]`).forEach(b => b.onclick = () => fn(list.find(x => x.id == b.dataset[attr])));
      on('edit', form); on('st', c => statement(kind, c)); on('bills', c => customerBills(c));
      on('del', guard(async c => { if (confirm('Delete ' + c.name + '?')) { await api('DELETE', `/api/${kind}/${c.id}`); toast('Deleted'); load(); } }));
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
  main.innerHTML = `<h2>Expenses</h2><div class="row"><input type="date" id="ef" value="${monthStart()}"><input type="date" id="et" value="${todayStr()}"><button class="btn" id="ego">Filter</button><button class="btn p" id="eadd">+ Add expense</button><button class="btn" id="ecsv">Export CSV</button></div>
    <div class="grid g2x"><div class="card tw" id="elist"></div><div class="card" id="ecat"></div></div>`;
  let data = {items: [], categories: []};
  const load = guard(async () => {
    data = await api('GET', `/api/expenses?from=${$('#ef').value}&to=${$('#et').value}`);
    $('#elist').innerHTML = table(['Date', 'Category', 'Note', 'Mode', 'By', ['Amount', 'r'], ''], data.items.map(e => `<tr><td>${esc(e.date)}</td><td>${esc(e.category)}</td><td class="mute">${esc(e.note)}</td><td>${esc(e.mode)}</td><td class="mute">${esc(e.username)}</td><td class="r">${money(e.amount)}</td><td><button class="btn sm d" data-del="${e.id}">✕</button></td></tr>`).join(''), 'No expenses in this period.');
    const by = {}; data.items.forEach(e => by[e.category] = (by[e.category] || 0) + e.amount);
    const tot = data.items.reduce((a, e) => a + e.amount, 0);
    $('#ecat').innerHTML = `<b>By category</b>${Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="tot"><span>${esc(k)}</span><span>${money(v)}</span></div><div class="meter"><i style="width:${(v / tot * 100).toFixed(1)}%"></i></div>`).join('') || '<p class="mute">-</p>'}<div class="tot b"><span>Total</span><span>${money(tot)}</span></div>`;
    $('#elist').querySelectorAll('[data-del]').forEach(b => b.onclick = guard(async () => { if (!confirm('Delete this expense?')) return; await api('DELETE', '/api/expenses/' + b.dataset.del); toast('Deleted'); load(); }));
  });
  $('#ego').onclick = load;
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
    $('#rgclose').onsubmit = guard(async e => { e.preventDefault(); if (!confirm('Close the register now?')) return; const x = await api('POST', '/api/register/close', {counted: e.target.counted.value, note: e.target.note.value}); toast(`Register closed. Difference ${money(x.difference)}`); route(); });
  }
  if (can('manager')) {
    const h = await api('GET', '/api/register/history');
    $('#rghist').innerHTML = `<div class="card tw"><b>History</b>${table(['Opened', 'By', 'Closed', ['Opening', 'r'], ['Expected', 'r'], ['Counted', 'r'], ['Difference', 'r'], 'Note'], h.map(x => `<tr><td>${esc(x.opened_at)}</td><td>${esc(x.opened_by)}</td><td>${esc(x.closed_at || 'open')}</td><td class="r">${money(x.opening)}</td><td class="r">${x.status === 'closed' ? money(x.expected) : '-'}</td><td class="r">${x.status === 'closed' ? money(x.counted) : '-'}</td><td class="r ${x.status === 'closed' && Math.abs(x.counted - x.expected) > 0.01 ? (x.counted < x.expected ? 'low' : 'warn') : ''}">${x.status === 'closed' ? money(x.counted - x.expected) : '-'}</td><td class="mute">${esc(x.note)}</td></tr>`).join(''))}</div>`;
  }
}

/* ---------- reports ---------- */
const REPORTS = [['Sales', [['sales_daily', 'Daily sales'], ['sales_product', 'Sales by product'], ['sales_category', 'Sales by category'], ['sales_cashier', 'Sales by cashier'], ['sales_hourly', 'Sales by hour'], ['payment_modes', 'Payment modes'], ['returns', 'Sales returns'], ['top_customers', 'Top customers']]],
  ['Accounts', [['pnl', 'Profit & Loss'], ['daybook', 'Day book (cash/bank in-out)'], ['expenses', 'Expenses by category'], ['purchases', 'Purchase register'], ['customer_dues', 'Customer dues'], ['supplier_dues', 'Supplier dues']]],
  ['GST', [['gst', 'GST summary (by rate)'], ['gst_hsn', 'HSN-wise summary']]],
  ['Stock', [['stock_valuation', 'Stock valuation'], ['low_stock', 'Low stock'], ['expiry', 'Expiry list'], ['dead_stock', 'Dead stock (not sold in period)']]]];
async function pageReports() {
  main.innerHTML = `<h2>Reports</h2><div class="row"><select name="rk" style="width:auto">${REPORTS.map(([g, l]) => `<optgroup label="${g}">${l.map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</optgroup>`).join('')}</select>
    <select id="rq" style="width:auto"><option value="">Quick range…</option><option value="today">Today</option><option value="yday">Yesterday</option><option value="7">Last 7 days</option><option value="month">This month</option><option value="lmonth">Last month</option><option value="fy">This financial year</option></select>
    <input type="date" id="rf" value="${monthStart()}"><input type="date" id="rt" value="${todayStr()}"><button class="btn p" id="rgo">Run</button><button class="btn" id="rcsv">Export CSV</button><button class="btn" id="rprint">Print</button></div><div class="card tw" id="rout"></div>`;
  let cur = null;
  const name = () => N('rk').selectedOptions[0].textContent;
  const run = guard(async () => {
    cur = await api('GET', `/api/reports/${N('rk').value}?from=${$('#rf').value}&to=${$('#rt').value}`);
    const isNum = v => typeof v === 'number';
    $('#rout').innerHTML = table(cur.columns, cur.rows.map(r => `<tr class="${/^(TOTAL|NET PROFIT|GROSS PROFIT|Net sales)$/.test(r[0]) || r[1] === 'TOTAL' ? 'b' : ''}">` + r.map(v => `<td class="${isNum(v) ? 'r' : ''} ${isNum(v) && v < 0 ? 'low' : ''}">${isNum(v) ? v.toLocaleString('en-IN', {maximumFractionDigits: 2}) : esc(v)}</td>`).join('') + '</tr>').join(''), 'No data for this selection.');
  });
  $('#rq').onchange = () => {
    const v = $('#rq').value, d = new Date(), f = x => new Date(x - x.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
    let a = d, b = d;
    if (v === 'yday') { a = b = new Date(d.getTime() - 864e5); } else if (v === '7') a = new Date(d.getTime() - 6 * 864e5);
    else if (v === 'month') a = new Date(d.getFullYear(), d.getMonth(), 1); else if (v === 'lmonth') { a = new Date(d.getFullYear(), d.getMonth() - 1, 1); b = new Date(d.getFullYear(), d.getMonth(), 0); }
    else if (v === 'fy') a = new Date(d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1, 3, 1);
    if (v) { $('#rf').value = f(a); $('#rt').value = f(b); run(); }
  };
  $('#rgo').onclick = run; N('rk').onchange = run;
  $('#rcsv').onclick = () => { if (!cur) return toast('Run a report first', true); downloadCSV(N('rk').value + '.csv', [cur.columns, ...cur.rows]); };
  $('#rprint').onclick = () => { if (!cur) return toast('Run a report first', true); printHTML(`${name()} · ${$('#rf').value} to ${$('#rt').value}`, $('#rout').innerHTML); };
  run();
}

/* ---------- users & activity (admin) ---------- */
async function pageUsers() {
  const list = await api('GET', '/api/users');
  main.innerHTML = `<h2>Users</h2><p class="mute">Cashier: billing, sales list, customers, cash register. Manager: everything except users, activity log, backup and shop settings. Admin: everything.</p>
    <div class="row"><button class="btn p" id="uadd">+ Add user</button></div><div class="card tw">${table(['Username', 'Name', 'Role', 'Status', ''], list.map(u => `<tr><td>${esc(u.username)}</td><td>${esc(u.name)}</td><td><span class="pill">${esc(u.role)}</span></td><td>${u.active ? 'Active' : '<span class="low">Disabled</span>'}</td><td class="r"><button class="btn sm" data-e="${u.id}">Edit</button></td></tr>`).join(''))}</div>`;
  const roles = [['cashier', 'Cashier'], ['manager', 'Manager'], ['admin', 'Admin']];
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
    <form class="card" id="sf3"><b>Billing & loyalty</b><div class="form" style="margin-top:10px">${sel('round_off', 'Round bill total to nearest ₹1', [['1', 'Yes'], ['0', 'No']], s.round_off)}${sel('loyalty_enabled', 'Loyalty points', [['1', 'On'], ['0', 'Off']], s.loyalty_enabled)}
    ${fld('loyalty_earn_per', 'Earn 1 point for every ₹', s.loyalty_earn_per, 'number', 'step="1" min="1"')}${fld('loyalty_point_value', 'Value of 1 point when redeemed ₹', s.loyalty_point_value, 'number', 'step="0.01" min="0"')}</div><div class="acts"><button class="btn p">Save</button></div></form>` : ''}
    <form class="card" id="sf2"><b>Change my password</b><div class="form" style="margin-top:10px">${fld('old', 'Current password', '', 'password', 'required', 'full')}${fld('new', 'New password (min 6)', '', 'password', 'required minlength="6"', 'full')}</div><div class="acts"><button class="btn p">Change</button></div></form>
    ${admin ? `<div class="card"><b>Backup</b><p class="mute">Download a full copy of the database (all products, bills, customers, accounts). Keep it somewhere safe — e.g. Google Drive — every week.</p><div class="acts"><a class="btn p" href="/api/backup">Download backup</a></div></div>` : ''}
    <div class="card"><b>Keyboard shortcuts (Billing)</b><p class="mute">F2 – search / scan · F4 – customer · F8 – hold bill · F9 – checkout · Esc – close dialog</p></div></div>`;
  const grab = f => { const o = {}; new FormData(f).forEach((v, k) => o[k] = v); return o; };
  const saveCfg = guard(async e => { e.preventDefault(); CFG = await api('PUT', '/api/settings', grab(e.target)); toast('Saved'); });
  if (admin) { $('#sf1').onsubmit = saveCfg; $('#sf3').onsubmit = saveCfg; }
  $('#sf2').onsubmit = guard(async e => { e.preventDefault(); await api('POST', '/api/change-password', grab(e.target)); e.target.reset(); toast('Password changed'); });
}

/* ---------- POS ---------- */
const POS = {cart: [], products: [], customers: [], cat: '', holdId: null};
async function pagePOS() {
  [POS.products, POS.customers, CFG] = await Promise.all([api('GET', '/api/products'), api('GET', '/api/customers'), api('GET', '/api/settings')]);
  const holds = await api('GET', '/api/holds');
  const cats = [...new Set(POS.products.map(p => p.category).filter(Boolean))].sort();
  main.innerHTML = `<div class="pos"><div><div class="row"><input class="grow" id="ps" placeholder="Search item or scan barcode / SKU, press Enter  (F2)" autocomplete="off">
    <button class="btn" id="pholds">Held bills (${holds.length})</button></div>
    <div class="chips"><button class="chip ${POS.cat ? '' : 'on'}" data-c="">All</button>${cats.map(c => `<button class="chip ${POS.cat === c ? 'on' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('')}</div><div class="pgrid" id="pg"></div></div>
  <div class="card cart"><b>Current bill</b>${POS.holdId ? ' <span class="pill o">resumed</span>' : ''}<div class="tw" style="max-height:34vh;overflow:auto"><table id="ct"></table></div>
    <div style="margin-top:8px" class="form">
      <div class="full"><label>Customer (F4)</label><div style="display:flex;gap:6px"><select name="pc">${[['', 'Walk-in customer'], ...POS.customers.map(c => [c.id, c.name + (c.phone ? ' · ' + c.phone : '')])].map(([v, t]) => `<option value="${v}">${esc(t)}</option>`).join('')}</select><button type="button" class="btn" id="pcnew" title="New customer">+</button></div><div class="sm mute" id="pcinfo"></div></div>
      <div class="full"><label>Payment</label><div class="seg" id="pmodes">${[['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['split', 'Split'], ['credit', 'Udhaar']].map(([k, t]) => `<button type="button" data-m="${k}" class="${k === 'cash' ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      ${fld('pd', 'Discount (₹ or %)', '', 'text', 'placeholder="0 or 5%"')}<div id="ptsbox" style="display:none">${fld('pr', 'Redeem points', '', 'number', 'step="1" min="0"')}</div>
      <div id="cashbox">${fld('ptend', 'Cash received ₹', '', 'number', 'step="0.01" min="0"')}</div>
      <div id="paidbox" style="display:none">${fld('pp', 'Paid now ₹', 0, 'number', 'step="0.01" min="0"')}</div>
      <div id="splitbox" style="display:none" class="full"><div class="form f3">${fld('sc', 'Cash', '', 'number', 'step="0.01" min="0"')}${fld('su', 'UPI', '', 'number', 'step="0.01" min="0"')}${fld('sk', 'Card', '', 'number', 'step="0.01" min="0"')}</div></div>
    </div>
    <div id="ptot" style="margin-top:8px"></div>
    <div class="acts"><button class="btn" id="pclear">Clear</button><button class="btn" id="phold">Hold (F8)</button><button class="btn p" id="pco" style="flex:1;font-size:16px;padding:10px">Checkout (F9)</button></div><div class="err" id="perr"></div></div></div>`;
  const search = $('#ps');
  search.oninput = posGrid;
  search.onkeydown = e => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const q = search.value.trim().toLowerCase();
    if (!q) return;
    let m = POS.products.filter(p => (p.barcode && p.barcode.toLowerCase() === q) || p.sku.toLowerCase() === q);
    if (m.length !== 1) m = posFilter(q);
    if (m.length === 1) { posAdd(m[0].id); search.value = ''; posGrid(); } else toast(m.length ? 'Multiple matches - tap the item' : 'No item found', !m.length);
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
  posGrid(); posRender(); search.focus();
}
const posFilter = q => POS.products.filter(p => (!POS.cat || p.category === POS.cat) && (!q || (p.name + ' ' + p.sku + ' ' + (p.barcode || '') + ' ' + p.category + ' ' + (p.brand || '')).toLowerCase().includes(q)));
function posGrid() {
  const list = posFilter($('#ps').value.trim().toLowerCase()).slice(0, 120);
  $('#pg').innerHTML = list.map(p => `<button class="pcard ${p.stock <= 0 ? 'out' : ''}" data-id="${p.id}"><b>${esc(p.name)}</b><span>${money(p.price)} / ${esc(p.unit)}${p.mrp > p.price ? ` <s>${money(p.mrp)}</s>` : ''}</span><br><span class="${p.stock <= p.reorder ? 'low' : ''}">${qtyf(p.stock)} in stock</span></button>`).join('') || '<p class="mute">No items</p>';
  $('#pg').querySelectorAll('.pcard').forEach(b => b.onclick = () => posAdd(+b.dataset.id));
}
function posAdd(id) {
  const p = POS.products.find(x => x.id === id);
  const line = POS.cart.find(x => x.id === id);
  const have = line ? line.qty : 0;
  let q = 1;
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
  $('#ct').innerHTML = '<tr><th>Item</th><th style="width:78px">Qty</th><th class="r">Amt</th><th></th></tr>' + POS.cart.map((l, i) =>
    `<tr><td>${esc(l.name)}<br><span class="mute sm">${money(l.price)}/${esc(l.unit)}</span></td><td><input type="number" step="any" min="0" value="${l.qty}" data-i="${i}" class="qin"></td><td class="r">${money(l.qty * l.price)}</td><td><button class="btn sm d" data-rm="${i}">✕</button></td></tr>`).join('') +
    (POS.cart.length ? '' : '<tr><td colspan="4" class="mute">Cart is empty — scan or tap items</td></tr>');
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
    `<div class="mute sm">Prices include GST${t.savings > 0.005 ? ` · customer saves ${money(t.savings)}` : ''}${earn ? ` · earns ${earn} pts` : ''}</div>`;
}
const posCheckout = guard(async () => {
  if (!POS.cart.length) return toast('Cart is empty', true);
  const btn = $('#pco'); btn.disabled = true;
  try {
    const t = posTotals();
    const r = await api('POST', '/api/sales', {items: POS.cart.map(l => ({product_id: l.id, qty: l.qty})), customer_id: N('pc').value || null,
      payment_mode: POS.mode, discount: t.disc, paid: N('pp').value || 0, redeem_points: t.pts || 0, hold_id: POS.holdId,
      split: {cash: N('sc').value, upi: N('su').value, card: N('sk').value}});
    const tend = POS.mode === 'cash' && N('ptend').value !== '' ? +N('ptend').value - r.total : null;
    POS.cart = []; POS.holdId = null;
    const link = location.origin + '/invoice/' + r.id;
    const msg = `${CFG.shop_name}\nBill ${r.invoice_no}: ${money(r.total)}${r.due > 0 ? `\nBalance due: ${money(r.due)}` : ''}${r.points_earned ? `\nPoints earned: ${r.points_earned}` : ''}\nThank you! Visit again.`;
    modal('Sale complete · ' + r.invoice_no, `<p style="font-size:26px;margin:6px 0"><b>${money(r.total)}</b></p>${tend != null && tend >= 0 ? `<p style="font-size:18px">Return change: <b>${money(tend)}</b></p>` : ''}${r.due > 0 ? `<p class="warn">On udhaar: ${money(r.due)}</p>` : ''}
      <div class="row"><button type="button" class="btn p" onclick="openWin('/invoice/${r.id}?print=1')">Print invoice</button><button type="button" class="btn" onclick="openWin('/invoice/${r.id}')">View</button>
      ${r.customer_phone ? `<a class="btn" target="_blank" href="${waLink(r.customer_phone, msg)}">Send on WhatsApp</a>` : ''}</div>`, null, {label: 'New bill'});
    pagePOS();
  } finally { btn.disabled = false; }
});
const posHold = guard(async () => {
  if (!POS.cart.length) return toast('Cart is empty', true);
  const cust = posCustomer();
  const label = prompt('Name for this held bill', cust ? cust.name : 'Bill ' + new Date().toLocaleTimeString().slice(0, 5));
  if (label === null) return;
  if (POS.holdId) await api('DELETE', '/api/holds/' + POS.holdId);
  await api('POST', '/api/holds', {label, data: {cart: POS.cart, customer_id: N('pc').value, discount: N('pd').value}});
  POS.cart = []; POS.holdId = null; toast('Bill held'); pagePOS();
});
function posHolds(holds) {
  const m = modal('Held bills', holds.length ? table(['Name', 'Items', 'By', 'Time', ''], holds.map(h => `<tr><td>${esc(h.label)}</td><td>${h.data.cart.length}</td><td class="mute">${esc(h.username)}</td><td class="mute">${esc(h.created_at)}</td><td class="r nw"><button type="button" class="btn sm p" data-r="${h.id}">Resume</button> <button type="button" class="btn sm d" data-d="${h.id}">Delete</button></td></tr>`).join('')) : '<p class="mute">No held bills.</p>', null, {wide: true});
  m.form.querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
    if (POS.cart.length && !confirm('Current cart will be replaced. Continue?')) return;
    const h = holds.find(x => x.id == b.dataset.r);
    POS.cart = h.data.cart.map(l => { const p = POS.products.find(x => x.id === l.id); return p ? {...l, price: p.price, mrp: p.mrp, stock: p.stock, qty: Math.min(l.qty, p.stock)} : null; }).filter(l => l && l.qty > 0);
    POS.holdId = h.id; POS.restore = h.data; m.close(); pagePOS();
  });
  m.form.querySelectorAll('[data-d]').forEach(b => b.onclick = guard(async () => { await api('DELETE', '/api/holds/' + b.dataset.d); m.close(); toast('Deleted'); pagePOS(); }));
}
document.addEventListener('keydown', e => {
  if (!$('#ps') || document.querySelector('.ov')) return;
  const k = {F2: () => $('#ps').focus(), F4: () => N('pc').focus(), F8: posHold, F9: posCheckout}[e.key];
  if (k) { e.preventDefault(); k(); }
});

const PAGE = {dashboard: pageDashboard, pos: pagePOS, products: pageProducts, purchases: pagePurchases, sales: pageSales, register: pageRegister,
  customers: partyPage('customers', 'Customer', 'Receive payment'), suppliers: partyPage('suppliers', 'Supplier', 'Pay supplier'),
  stock: pageStock, expenses: pageExpenses, reports: pageReports, users: pageUsers, activity: pageActivity, settings: pageSettings};

(async () => {
  try { await start(); } catch (e) { showLogin(); }
})();
