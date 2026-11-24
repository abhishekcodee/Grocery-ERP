/* Grocery ERP front-end (vanilla JS) */
const $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
const money = n => '₹' + Number(n || 0).toLocaleString('en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2});
const qtyf = n => Number(Number(n || 0).toFixed(3)).toString();
const main = $('#main');
const N = n => document.querySelector('#main [name="' + n + '"]');

async function api(method, url, body) {
  const r = await fetch(url, {method, headers: {'Content-Type': 'application/json'}, body: body ? JSON.stringify(body) : undefined});
  let data = {};
  try { data = await r.json(); } catch (e) {}
  if (r.status === 401 && url !== '/api/login') { showLogin(); throw new Error('Please sign in'); }
  if (!r.ok) throw new Error(data.error || ('Error ' + r.status));
  return data;
}
function toast(msg, err) {
  const d = document.createElement('div');
  if (err) d.className = 'e';
  d.textContent = msg;
  $('#toast').appendChild(d);
  setTimeout(() => d.remove(), err ? 5000 : 2800);
}
const guard = fn => async (...a) => { try { return await fn(...a); } catch (e) { toast(e.message, true); } };

/* ---------- modal helper ---------- */
function modal(title, body, onSave, opts = {}) {
  const ov = document.createElement('div');
  ov.className = 'ov';
  ov.innerHTML = `<form class="modal ${opts.wide ? 'w' : ''}"><h3>${esc(title)}</h3>${body}<div class="err"></div>
    <div class="acts"><button type="button" class="btn" data-x>${onSave ? 'Cancel' : 'Close'}</button>${onSave ? `<button class="btn p">${opts.label || 'Save'}</button>` : ''}</div></form>`;
  document.body.appendChild(ov);
  const form = ov.querySelector('form');
  const close = () => ov.remove();
  form.querySelector('[data-x]').onclick = close;
  form.onsubmit = async e => {
    e.preventDefault();
    if (!onSave) return close();
    const btn = form.querySelector('.btn.p');
    btn.disabled = true;
    try {
      const fd = {};
      new FormData(form).forEach((v, k) => { fd[k] = v; });
      await onSave(fd, form);
      close();
    } catch (er) { form.querySelector('.err').textContent = er.message; btn.disabled = false; }
  };
  const first = form.querySelector('input:not([type=hidden]),select');
  if (first) first.focus();
  return {close, form};
}
const fld = (name, label, val = '', type = 'text', extra = '', cls = '') =>
  `<div class="${cls}"><label>${label}</label><input name="${name}" type="${type}" value="${esc(val)}" ${extra}></div>`;
const sel = (name, label, opts, val, cls = '') =>
  `<div class="${cls}"><label>${label}</label><select name="${name}">${opts.map(o => { const [v, t] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}" ${String(v) === String(val) ? 'selected' : ''}>${esc(t)}</option>`; }).join('')}</select></div>`;

/* ---------- auth / shell ---------- */
const PAGES = [['dashboard', 'Dashboard'], ['pos', 'Billing (POS)'], ['products', 'Products'], ['purchases', 'Purchases'], ['sales', 'Sales'],
  ['customers', 'Customers'], ['suppliers', 'Suppliers'], ['stock', 'Stock'], ['reports', 'Reports'], ['settings', 'Settings']];

function showLogin() { $('#app').style.display = 'none'; $('#login').style.display = 'flex'; $('#lp').focus(); }
$('#loginForm').onsubmit = async e => {
  e.preventDefault();
  try {
    await api('POST', '/api/login', {username: $('#lu').value, password: $('#lp').value});
    $('#le').textContent = ''; $('#lp').value = '';
    start();
  } catch (er) { $('#le').textContent = er.message; }
};
async function start() {
  $('#login').style.display = 'none'; $('#app').style.display = 'flex';
  $('#nav').innerHTML = '<h1>🛒 Grocery ERP</h1>' + PAGES.map(([k, t]) => `<a data-p="${k}" href="#${k}">${t}</a>`).join('') +
    '<div class="sp"></div><a id="logout">Sign out</a>';
  $('#logout').onclick = async () => { await api('POST', '/api/logout'); showLogin(); };
  route();
}
async function route() {
  const p = (location.hash || '#dashboard').slice(1);
  const page = PAGES.find(x => x[0] === p) ? p : 'dashboard';
  document.querySelectorAll('nav a[data-p]').forEach(a => a.classList.toggle('on', a.dataset.p === page));
  main.innerHTML = '<p class="mute">Loading…</p>';
  try { await PAGE[page](); } catch (e) { if (e.message !== 'Please sign in') main.innerHTML = `<p class="low">${esc(e.message)}</p>`; }
}
window.addEventListener('hashchange', route);

/* ---------- dashboard ---------- */
async function pageDashboard() {
  const d = await api('GET', '/api/dashboard');
  const max = Math.max(1, ...d.last7.map(x => x.total));
  main.innerHTML = `<h2>Dashboard</h2>
  <div class="grid g4">
    <div class="card tile"><div class="l">Today's sales</div><div class="v">${money(d.today_sales.v)}</div><div class="s">${d.today_sales.n} invoices</div></div>
    <div class="card tile"><div class="l">This month</div><div class="v">${money(d.month_sales.v)}</div><div class="s">${d.month_sales.n} invoices · profit ${money(d.month_profit)}</div></div>
    <div class="card tile"><div class="l">Stock value (at cost)</div><div class="v">${money(d.stock_value)}</div><div class="s">${d.low_stock_count} ${d.low_stock_count === 1 ? "item" : "items"} low</div></div>
    <div class="card tile"><div class="l">Customers owe you</div><div class="v">${money(d.customer_dues)}</div><div class="s">You owe suppliers: ${money(d.supplier_dues)}</div></div>
  </div><br>
  <div class="grid g2">
    <div class="card"><b>Last 7 days</b><div class="bar">${d.last7.map(x => `<div title="${money(x.total)}"><i style="height:${Math.round(x.total / max * 100)}%"></i>${x.date.slice(5)}</div>`).join('')}</div></div>
    <div class="card"><b>Top products this month</b><table>${d.top_products.map(p => `<tr><td>${esc(p.name)}</td><td class="r mute">${qtyf(p.qty)}</td><td class="r">${money(p.amount)}</td></tr>`).join('') || '<tr><td class="mute">No sales yet</td></tr>'}</table></div>
    <div class="card"><b>Low stock</b><table>${d.low_stock.map(p => `<tr><td>${esc(p.name)}</td><td class="r low">${qtyf(p.stock)} ${esc(p.unit)}</td><td class="r mute">min ${qtyf(p.reorder)}</td></tr>`).join('') || '<tr><td class="mute">All good</td></tr>'}</table></div>
    <div class="card"><b>Expiring within 30 days</b><table>${d.expiring.map(p => `<tr><td>${esc(p.name)}</td><td class="r warn">${esc(p.expiry)}</td><td class="r mute">${qtyf(p.stock)}</td></tr>`).join('') || '<tr><td class="mute">Nothing expiring soon</td></tr>'}</table></div>
  </div>`;
}

/* ---------- products ---------- */
const UNITS = ['pcs', 'pack', 'kg', 'g', 'l', 'ml', 'dozen'];
const GSTS = [0, 5, 12, 18, 28];
let PRODUCTS = [];
async function pageProducts() {
  main.innerHTML = `<h2>Products</h2><div class="row"><input class="grow" id="pq" placeholder="Search name / SKU / barcode / category"><label style="margin:0"><input type="checkbox" id="plow" style="width:auto"> Low stock only</label><button class="btn p" id="padd">+ Add product</button></div><div class="card tw" id="plist"></div>`;
  $('#padd').onclick = () => productForm();
  $('#pq').oninput = loadProducts; $('#plow').onchange = loadProducts;
  await loadProducts();
}
const loadProducts = guard(async () => {
  PRODUCTS = await api('GET', '/api/products?q=' + encodeURIComponent($('#pq').value) + ($('#plow').checked ? '&low=1' : ''));
  $('#plist').innerHTML = `<table><tr><th>Name</th><th>SKU</th><th>Category</th><th class="r">Stock</th><th class="r">Cost</th><th class="r">Price</th><th class="r">GST</th><th>Expiry</th><th></th></tr>` +
    PRODUCTS.map(p => `<tr><td>${esc(p.name)}</td><td class="mute">${esc(p.sku)}</td><td>${esc(p.category)}</td>
    <td class="r ${p.stock <= p.reorder ? 'low' : ''}">${qtyf(p.stock)} ${esc(p.unit)}</td><td class="r">${money(p.cost)}</td><td class="r">${money(p.price)}</td><td class="r">${qtyf(p.gst)}%</td><td>${esc(p.expiry)}</td>
    <td class="r" style="white-space:nowrap"><button class="btn sm" onclick="productForm(${p.id})">Edit</button> <button class="btn sm" onclick="adjustForm(${p.id})">Adjust</button> <button class="btn sm d" onclick="delProduct(${p.id})">Delete</button></td></tr>`).join('') +
    '</table>' + (PRODUCTS.length ? '' : '<p class="mute">No products found.</p>');
});
window.productForm = async id => {
  const p = id ? (await api('GET', '/api/products?q=')).find(x => x.id === id) : {gst: 5, unit: 'pcs'};
  modal(id ? 'Edit product' : 'New product', `<div class="form">
    ${fld('name', 'Name *', p.name, 'text', 'required', 'full')}
    ${fld('sku', 'SKU (auto if empty)', p.sku)}${fld('barcode', 'Barcode', p.barcode)}
    ${fld('category', 'Category', p.category, 'text', 'list="cats"')}<datalist id="cats">${[...new Set(PRODUCTS.map(x => x.category).filter(Boolean))].map(c => `<option>${esc(c)}</option>`).join('')}</datalist>
    ${sel('unit', 'Unit', UNITS, p.unit)}
    ${fld('mrp', 'MRP', p.mrp, 'number', 'step="0.01" min="0"')}${fld('cost', 'Cost price', p.cost, 'number', 'step="0.01" min="0"')}
    ${fld('price', 'Selling price (incl. GST) *', p.price, 'number', 'step="0.01" min="0" required')}${sel('gst', 'GST %', GSTS, p.gst)}
    ${fld('reorder', 'Reorder level', p.reorder, 'number', 'step="any" min="0"')}${fld('expiry', 'Expiry date', p.expiry, 'date')}
    ${id ? '' : fld('stock', 'Opening stock', 0, 'number', 'step="any" min="0"')}</div>`,
    async d => { await api(id ? 'PUT' : 'POST', '/api/products' + (id ? '/' + id : ''), d); toast('Product saved'); loadProducts(); });
};
window.delProduct = guard(async id => { if (!confirm('Delete this product? Past invoices are kept.')) return; await api('DELETE', '/api/products/' + id); toast('Deleted'); loadProducts(); });
window.adjustForm = async id => {
  const list = await api('GET', '/api/products');
  modal('Stock adjustment', `<div class="form">${sel('product_id', 'Product', list.map(p => [p.id, `${p.name} (stock ${qtyf(p.stock)})`]), id, 'full')}
    ${fld('change', 'Change (+ add / − remove)', '', 'number', 'step="any" required')}${sel('reason', 'Reason', ['Stock count correction', 'Damaged / wastage', 'Expired', 'Returned to supplier', 'Other'], '')}</div>`,
    async d => { await api('POST', '/api/stock/adjust', d); toast('Stock updated'); route(); });
};

/* ---------- purchases ---------- */
async function pagePurchases() {
  const list = await api('GET', '/api/purchases');
  main.innerHTML = `<h2>Purchases</h2><div class="row"><button class="btn p" id="pnew">+ New purchase</button></div><div class="card tw"><table><tr><th>#</th><th>Date</th><th>Supplier</th><th>Bill no</th><th class="r">Total</th><th class="r">Paid</th><th class="r">Due</th><th></th></tr>` +
    list.map(p => `<tr><td>PUR-${p.id}</td><td>${esc(p.date)}</td><td>${esc(p.supplier)}</td><td>${esc(p.bill_no)}</td><td class="r">${money(p.total)}</td><td class="r">${money(p.paid)}</td><td class="r ${p.total - p.paid > 0.005 ? 'warn' : ''}">${money(p.total - p.paid)}</td><td><button class="btn sm" onclick="viewPurchase(${p.id})">View</button></td></tr>`).join('') + '</table></div>';
  $('#pnew').onclick = guard(purchaseForm);
}
window.viewPurchase = guard(async id => {
  const p = await api('GET', '/api/purchases/' + id);
  modal('PUR-' + id + ' · ' + p.supplier, `<table><tr><th>Item</th><th class="r">Qty</th><th class="r">Cost</th><th class="r">Amount</th></tr>${p.items.map(i => `<tr><td>${esc(i.name)}</td><td class="r">${qtyf(i.qty)}</td><td class="r">${money(i.cost)}</td><td class="r">${money(i.qty * i.cost)}</td></tr>`).join('')}</table><p class="r"><b>Total ${money(p.total)}</b> · Paid ${money(p.paid)}</p>`, null);
});
async function purchaseForm() {
  const [sups, prods] = await Promise.all([api('GET', '/api/suppliers'), api('GET', '/api/products')]);
  if (!sups.length) return toast('Add a supplier first', true);
  const m = modal('New purchase', `<div class="form">${sel('supplier_id', 'Supplier', sups.map(s => [s.id, s.name]), '')}${fld('bill_no', 'Supplier bill no', '')}
    ${fld('date', 'Date', new Date().toISOString().slice(0, 10), 'date')}${fld('paid', 'Amount paid now', 0, 'number', 'step="0.01" min="0"')}</div><br>
    <table id="pitems"><tr><th>Product</th><th style="width:90px">Qty</th><th style="width:110px">Unit cost</th><th style="width:140px">Expiry</th><th class="r" style="width:90px">Amount</th><th></th></tr></table>
    <button type="button" class="btn sm" id="padd2">+ Add line</button> <b style="float:right" id="ptotal">Total ₹0.00</b>`,
    async (d, form) => {
      const items = [...form.querySelectorAll('tr.pl')].map(tr => ({product_id: tr.querySelector('.pp').value, qty: tr.querySelector('.pq').value, cost: tr.querySelector('.pc').value, expiry: tr.querySelector('.pe').value})).filter(i => i.qty);
      await api('POST', '/api/purchases', {supplier_id: d.supplier_id, bill_no: d.bill_no, date: d.date, paid: d.paid, items});
      toast('Purchase recorded, stock updated'); route();
    }, {wide: true, label: 'Save purchase'});
  const tbl = m.form.querySelector('#pitems');
  const calc = () => { let t = 0; tbl.querySelectorAll('tr.pl').forEach(tr => { const a = (+tr.querySelector('.pq').value || 0) * (+tr.querySelector('.pc').value || 0); tr.querySelector('.pa').textContent = money(a); t += a; }); m.form.querySelector('#ptotal').textContent = 'Total ' + money(t); };
  const addLine = () => {
    const tr = document.createElement('tr'); tr.className = 'pl';
    tr.innerHTML = `<td><select class="pp">${prods.map(p => `<option value="${p.id}" data-c="${p.cost}">${esc(p.name)}</option>`).join('')}</select></td>
      <td><input class="pq" type="number" step="any" min="0"></td><td><input class="pc" type="number" step="0.01" min="0"></td><td><input class="pe" type="date"></td><td class="r pa">₹0.00</td><td><button type="button" class="btn sm d">✕</button></td>`;
    const ps = tr.querySelector('.pp'), pc = tr.querySelector('.pc');
    const setCost = () => { pc.value = ps.selectedOptions[0].dataset.c; calc(); };
    ps.onchange = setCost; setCost();
    tr.addEventListener('input', calc);
    tr.querySelector('button').onclick = () => { tr.remove(); calc(); };
    tbl.appendChild(tr);
  };
  m.form.querySelector('#padd2').onclick = addLine; addLine();
}

/* ---------- sales list ---------- */
async function pageSales() {
  main.innerHTML = `<h2>Sales & Invoices</h2><div class="row"><input class="grow" id="sq" placeholder="Invoice no / customer"><input id="sf" type="date"><input id="st" type="date"><button class="btn" id="sgo">Filter</button></div><div class="card tw" id="slist"></div>`;
  $('#sgo').onclick = loadSales; $('#sq').oninput = loadSales;
  await loadSales();
}
const loadSales = guard(async () => {
  const list = await api('GET', `/api/sales?q=${encodeURIComponent($('#sq').value)}&from=${$('#sf').value}&to=${$('#st').value}`);
  $('#slist').innerHTML = '<table><tr><th>Invoice</th><th>Date</th><th>Customer</th><th>Mode</th><th class="r">Total</th><th class="r">Due</th><th>Status</th><th></th></tr>' +
    list.map(s => `<tr><td>${esc(s.invoice_no)}</td><td>${esc(s.date)}</td><td>${esc(s.customer || 'Walk-in')}</td><td>${esc(s.payment_mode)}</td><td class="r">${money(s.total)}</td><td class="r ${s.total - s.paid > 0.005 && s.status === 'completed' ? 'warn' : ''}">${s.status === 'completed' ? money(s.total - s.paid) : '-'}</td>
    <td><span class="pill ${s.status === 'cancelled' ? 'x' : ''}">${s.status}</span></td><td class="r" style="white-space:nowrap"><button class="btn sm" onclick="window.open('/invoice/${s.id}')">View</button> <button class="btn sm" onclick="window.open('/invoice/${s.id}?print=1')">Print</button>
    ${s.status === 'completed' ? `<button class="btn sm d" onclick="cancelSale(${s.id})">Cancel</button>` : ''}</td></tr>`).join('') + '</table>' + (list.length ? '' : '<p class="mute">No invoices.</p>');
});
window.cancelSale = guard(async id => { if (!confirm('Cancel this invoice? Stock will be restored.')) return; await api('POST', `/api/sales/${id}/cancel`); toast('Invoice cancelled'); loadSales(); });

/* ---------- customers & suppliers ---------- */
function partyPage(kind, label, payLabel, extra) {
  return async () => {
    main.innerHTML = `<h2>${label}s</h2><div class="row"><input class="grow" id="cq" placeholder="Search name / phone"><button class="btn p" id="cadd">+ Add ${label.toLowerCase()}</button></div><div class="card tw" id="clist"></div>`;
    const load = guard(async () => {
      const list = await api('GET', `/api/${kind}?q=${encodeURIComponent($('#cq').value)}`);
      $('#clist').innerHTML = `<table><tr><th>Name</th><th>Phone</th><th>Address</th>${extra.map(e => `<th>${e[1]}</th>`).join('')}<th class="r">${kind === 'customers' ? 'Owes you' : 'You owe'}</th><th></th></tr>` +
        list.map(c => `<tr><td>${esc(c.name)}</td><td>${esc(c.phone)}</td><td>${esc(c.address)}</td>${extra.map(e => `<td>${esc(c[e[0]])}</td>`).join('')}<td class="r ${c.balance > 0.005 ? 'warn' : ''}">${money(c.balance)}</td>
        <td class="r" style="white-space:nowrap">${c.balance > 0.005 ? `<button class="btn sm" data-pay="${c.id}">${payLabel}</button> ` : ''}<button class="btn sm" data-edit="${c.id}">Edit</button> <button class="btn sm d" data-del="${c.id}">Delete</button></td></tr>`).join('') + '</table>';
      $('#clist').querySelectorAll('[data-edit]').forEach(b => b.onclick = () => form(list.find(x => x.id == b.dataset.edit)));
      $('#clist').querySelectorAll('[data-del]').forEach(b => b.onclick = guard(async () => { if (confirm('Delete?')) { await api('DELETE', `/api/${kind}/${b.dataset.del}`); toast('Deleted'); load(); } }));
      $('#clist').querySelectorAll('[data-pay]').forEach(b => b.onclick = () => { const c = list.find(x => x.id == b.dataset.pay); modal(`${payLabel} · ${c.name}`, `<div class="form">${fld('amount', `Amount (due ${money(c.balance)})`, c.balance, 'number', `step="0.01" min="0.01" max="${c.balance}" required`)}${sel('mode', 'Mode', ['cash', 'upi', 'card', 'bank'], 'cash')}${fld('note', 'Note', '', 'text', '', 'full')}</div>`, async d => { await api('POST', `/api/${kind}/${c.id}/payment`, d); toast('Payment recorded'); load(); }); });
    });
    const form = c => {
      c = c || {};
      modal(c.id ? `Edit ${label.toLowerCase()}` : `New ${label.toLowerCase()}`, `<div class="form">${fld('name', 'Name *', c.name, 'text', 'required', 'full')}${fld('phone', 'Phone', c.phone)}${extra.map(e => fld(e[0], e[1], c[e[0]])).join('')}${fld('address', 'Address', c.address, 'text', '', 'full')}</div>`,
        async d => { await api(c.id ? 'PUT' : 'POST', `/api/${kind}` + (c.id ? '/' + c.id : ''), d); toast('Saved'); load(); });
    };
    $('#cadd').onclick = () => form(); $('#cq').oninput = load;
    await load();
  };
}

/* ---------- stock log ---------- */
async function pageStock() {
  const log = await api('GET', '/api/stock/log');
  main.innerHTML = `<h2>Stock movements</h2><div class="row"><button class="btn p" onclick="adjustForm()">Adjust stock</button></div><div class="card tw"><table><tr><th>Date</th><th>Product</th><th class="r">Change</th><th>Reason</th><th>Ref</th></tr>` +
    log.map(l => `<tr><td>${esc(l.date)}</td><td>${esc(l.name)}</td><td class="r ${l.change < 0 ? 'low' : ''}">${l.change > 0 ? '+' : ''}${qtyf(l.change)}</td><td>${esc(l.reason)}</td><td class="mute">${esc(l.ref)}</td></tr>`).join('') + '</table></div>';
}

/* ---------- reports ---------- */
const REPORTS = [['sales_daily', 'Daily sales'], ['sales_product', 'Sales by product'], ['gst', 'GST summary'], ['stock_valuation', 'Stock valuation'], ['low_stock', 'Low stock'], ['expiry', 'Expiry list'], ['customer_dues', 'Customer dues'], ['supplier_dues', 'Supplier dues']];
async function pageReports() {
  const t = new Date().toISOString().slice(0, 10), m = t.slice(0, 8) + '01';
  main.innerHTML = `<h2>Reports</h2><div class="row">${sel('rk', '', REPORTS, 'sales_daily')}<input type="date" id="rf" value="${m}"><input type="date" id="rt" value="${t}"><button class="btn p" id="rgo">Run</button><button class="btn" id="rcsv">Export CSV</button></div><div class="card tw" id="rout"></div>`;
  let cur = null;
  const run = guard(async () => {
    cur = await api('GET', `/api/reports/${document.querySelector('[name=rk]').value}?from=${$('#rf').value}&to=${$('#rt').value}`);
    $('#rout').innerHTML = '<table><tr>' + cur.columns.map(c => `<th>${esc(c)}</th>`).join('') + '</tr>' + cur.rows.map(r => '<tr>' + r.map(v => `<td>${esc(v)}</td>`).join('') + '</tr>').join('') + '</table>' + (cur.rows.length ? '' : '<p class="mute">No data for this selection.</p>');
  });
  $('#rgo').onclick = run;
  $('#rcsv').onclick = () => {
    if (!cur) return toast('Run a report first', true);
    const q = v => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const csv = [cur.columns, ...cur.rows].map(r => r.map(q).join(',')).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], {type: 'text/csv'})); a.download = document.querySelector('[name=rk]').value + '.csv'; a.click();
  };
  run();
}

/* ---------- settings ---------- */
async function pageSettings() {
  const s = await api('GET', '/api/settings');
  main.innerHTML = `<h2>Settings</h2><div class="grid g2"><form class="card" id="sf1"><b>Shop details (printed on invoices)</b><div class="form" style="margin-top:10px">
    ${fld('shop_name', 'Shop name', s.shop_name, 'text', '', 'full')}${fld('shop_address', 'Address', s.shop_address, 'text', '', 'full')}${fld('shop_phone', 'Phone', s.shop_phone)}${fld('shop_gstin', 'GSTIN', s.shop_gstin)}${fld('invoice_footer', 'Invoice footer', s.invoice_footer, 'text', '', 'full')}</div><div class="acts"><button class="btn p">Save</button></div></form>
    <form class="card" id="sf2"><b>Change password</b><div class="form" style="margin-top:10px">${fld('old', 'Current password', '', 'password', 'required', 'full')}${fld('new', 'New password (min 6)', '', 'password', 'required minlength="6"', 'full')}</div><div class="acts"><button class="btn p">Change</button></div></form></div>`;
  const grab = f => { const o = {}; new FormData(f).forEach((v, k) => o[k] = v); return o; };
  $('#sf1').onsubmit = guard(async e => { e.preventDefault(); await api('PUT', '/api/settings', grab(e.target)); toast('Saved'); });
  $('#sf2').onsubmit = guard(async e => { e.preventDefault(); await api('POST', '/api/change-password', grab(e.target)); e.target.reset(); toast('Password changed'); });
}

/* ---------- POS ---------- */
const POS = {cart: [], products: [], customers: []};
async function pagePOS() {
  [POS.products, POS.customers] = await Promise.all([api('GET', '/api/products'), api('GET', '/api/customers')]);
  main.innerHTML = `<div class="pos"><div><div class="row"><input class="grow" id="ps" placeholder="Search item or scan barcode / SKU, press Enter  (F2)" autocomplete="off"></div><div class="pgrid" id="pg"></div></div>
  <div class="card cart"><b>Current bill</b><div class="tw" style="max-height:38vh;overflow:auto"><table id="ct"></table></div>
    <div style="margin-top:8px" class="form">${sel('pc', 'Customer', [['', 'Walk-in customer'], ...POS.customers.map(c => [c.id, c.name + (c.balance > 0 ? ` (owes ${money(c.balance)})` : '')])], '')}
    ${sel('pm', 'Payment', [['cash', 'Cash'], ['upi', 'UPI'], ['card', 'Card'], ['credit', 'Credit (udhaar)']], 'cash')}
    ${fld('pd', 'Discount ₹', 0, 'number', 'step="0.01" min="0"')}<div id="paidbox" style="display:none">${fld('pp', 'Paid now ₹', 0, 'number', 'step="0.01" min="0"')}</div></div>
    <div id="ptot" style="margin-top:8px"></div>
    <div class="acts"><button class="btn" id="pclear">Clear</button><button class="btn p" id="pco" style="flex:1;font-size:16px;padding:10px">Checkout</button></div><div class="err" id="perr"></div></div></div>`;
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
  N('pm').onchange = () => { $('#paidbox').style.display = N('pm').value === 'credit' ? '' : 'none'; posRender(); };
  N('pd').oninput = posRender; N('pp').oninput = posRender;
  $('#pclear').onclick = () => { POS.cart = []; N('pd').value = 0; posRender(); };
  $('#pco').onclick = posCheckout;
  posGrid(); posRender(); search.focus();
}
const posFilter = q => POS.products.filter(p => !q || (p.name + ' ' + p.sku + ' ' + (p.barcode || '') + ' ' + p.category).toLowerCase().includes(q));
function posGrid() {
  const list = posFilter($('#ps').value.trim().toLowerCase()).slice(0, 80);
  $('#pg').innerHTML = list.map(p => `<button class="pcard ${p.stock <= 0 ? 'out' : ''}" data-id="${p.id}"><b>${esc(p.name)}</b><span>${money(p.price)} / ${esc(p.unit)}</span><br><span class="${p.stock <= p.reorder ? 'low' : ''}">${qtyf(p.stock)} in stock</span></button>`).join('') || '<p class="mute">No items</p>';
  $('#pg').querySelectorAll('.pcard').forEach(b => b.onclick = () => posAdd(+b.dataset.id));
}
function posAdd(id) {
  const p = POS.products.find(x => x.id === id);
  const line = POS.cart.find(x => x.id === id);
  const have = line ? line.qty : 0;
  if (have + 1 > p.stock + 1e-9) { if (p.stock > have) { addQty(line, p.stock - have); } else toast(`Only ${qtyf(p.stock)} ${p.unit} of ${p.name} in stock`, true); return; }
  if (line) line.qty += 1; else POS.cart.push({id, name: p.name, price: p.price, gst: p.gst, unit: p.unit, stock: p.stock, qty: 1});
  posRender();
  function addQty(l, q) { if (l) l.qty += q; else POS.cart.push({id, name: p.name, price: p.price, gst: p.gst, unit: p.unit, stock: p.stock, qty: q}); posRender(); }
}
function posTotals() {
  const sub = POS.cart.reduce((a, l) => a + l.qty * l.price, 0);
  const disc = Math.min(Math.max(+N('pd').value || 0, 0), sub);
  return {sub, disc, total: sub - disc};
}
function posRender() {
  $('#ct').innerHTML = '<tr><th>Item</th><th style="width:74px">Qty</th><th class="r">Amt</th><th></th></tr>' + POS.cart.map((l, i) =>
    `<tr><td>${esc(l.name)}<br><span class="mute" style="font-size:12px">${money(l.price)}/${esc(l.unit)}</span></td><td><input type="number" step="any" min="0" value="${l.qty}" data-i="${i}" class="qin"></td><td class="r">${money(l.qty * l.price)}</td><td><button class="btn sm d" data-rm="${i}">✕</button></td></tr>`).join('') +
    (POS.cart.length ? '' : '<tr><td colspan="4" class="mute">Cart is empty</td></tr>');
  $('#ct').querySelectorAll('.qin').forEach(inp => {
    inp.onchange = () => { const l = POS.cart[+inp.dataset.i]; let q = +inp.value; if (!(q > 0)) { POS.cart.splice(+inp.dataset.i, 1); } else { if (q > l.stock) { toast(`Only ${qtyf(l.stock)} ${l.unit} in stock`, true); q = l.stock; } l.qty = q; } posRender(); };
  });
  $('#ct').querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { POS.cart.splice(+b.dataset.rm, 1); posRender(); });
  const t = posTotals();
  const credit = N('pm').value === 'credit';
  const paid = credit ? Math.min(Math.max(+N('pp').value || 0, 0), t.total) : t.total;
  $('#ptot').innerHTML = `<div class="tot"><span>Items</span><span>${POS.cart.length}</span></div><div class="tot"><span>Subtotal</span><span>${money(t.sub)}</span></div>` +
    (t.disc ? `<div class="tot"><span>Discount</span><span>-${money(t.disc)}</span></div>` : '') + (credit ? `<div class="tot"><span>Goes on credit</span><span>${money(t.total - paid)}</span></div>` : '') +
    `<div class="tot b"><span>Total</span><span>${money(t.total)}</span></div><div class="mute" style="font-size:12px">Prices include GST</div>`;
}
const posCheckout = guard(async () => {
  if (!POS.cart.length) return toast('Cart is empty', true);
  const btn = $('#pco'); btn.disabled = true;
  try {
    const r = await api('POST', '/api/sales', {items: POS.cart.map(l => ({product_id: l.id, qty: l.qty})), customer_id: N('pc').value || null,
      payment_mode: N('pm').value, discount: N('pd').value || 0, paid: N('pp').value || 0});
    POS.cart = [];
    modal('Sale complete · ' + r.invoice_no, `<p style="font-size:24px;margin:6px 0"><b>${money(r.total)}</b></p><div class="row"><button type="button" class="btn p" onclick="window.open('/invoice/${r.id}?print=1')">Print invoice</button><button type="button" class="btn" onclick="window.open('/invoice/${r.id}')">View</button></div>`, null);
    pagePOS();
  } finally { btn.disabled = false; }
});
document.addEventListener('keydown', e => { if (e.key === 'F2' && $('#ps')) { e.preventDefault(); $('#ps').focus(); } });

const PAGE = {dashboard: pageDashboard, pos: pagePOS, products: pageProducts, purchases: pagePurchases, sales: pageSales,
  customers: partyPage('customers', 'Customer', 'Receive payment', []), suppliers: partyPage('suppliers', 'Supplier', 'Pay supplier', [['gstin', 'GSTIN']]),
  stock: pageStock, reports: pageReports, settings: pageSettings};

(async () => {
  try { const me = await api('GET', '/api/me'); me.user ? start() : showLogin(); } catch (e) { showLogin(); }
})();
