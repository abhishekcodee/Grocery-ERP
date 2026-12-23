/* Grocery ERP - dashboard. Every number comes from the shop's own data through the existing API:
   /api/dashboard, /api/reports/*, /api/sales, /api/expenses, /api/products, /api/customers, /api/suppliers, /api/po, /api/holds */
const DASH = {preset: '30', from: '', to: '', trend: 'day', seq: 0, catColor: {}, topBy: 'rev', orders: 'bills'};
const inr = n => Math.round(Number(n) || 0).toLocaleString('en-IN');
const rup = n => (n < 0 ? '−₹' : '₹') + inr(Math.abs(n));
COUNT_FMT.money = rup;
COUNT_FMT.short = n => { const a = Math.abs(n), s = n < 0 ? '−₹' : '₹'; return a >= 1e7 ? s + (a / 1e7).toFixed(2) + ' Cr' : a >= 1e5 ? s + (a / 1e5).toFixed(2) + ' L' : rup(n); };
const tiny = n => { const a = Math.abs(n); return a >= 1e4 && a < 1e5 ? (n < 0 ? '−₹' : '₹') + (a / 1e3).toFixed(1) + 'k' : COUNT_FMT.short(n); };
const counter = (v, fmt, key) => `<span data-count="${v}" data-fmt="${fmt || ''}" data-key="${key || ''}">${(COUNT_FMT[fmt] || inr)(v)}</span>`;
/* change against a real earlier period; nothing is shown when there is nothing to compare with */
function delta(now, prev, against) {
  if (!(prev > 0)) return `<span>${against ? 'No earlier period to compare' : ''}</span>`;
  const p = (now - prev) / prev * 100, a = Math.abs(p), flat = a < .05;
  return `<span class="delta ${flat ? 'eq' : p < 0 ? 'dn' : ''}">${flat ? '' : ic(p < 0 ? 'arrdown' : 'arrup', 13)}${a >= 1000 ? '999+' : a.toFixed(a >= 100 ? 0 : 1)}%</span><span>${against}</span>`;
}
const emptyBox = (t, i = 'inbox') => `<div class="empty">${ic(i, 26)}<p>${t}</p></div>`;

async function pageDashboard() {
  const since = dstr(new Date(new Date().getFullYear(), new Date().getMonth() - 13, 1, 12));
  const [d, daily, products, customers, suppliers, po, holds] = await Promise.all([api('GET', '/api/dashboard'), api('GET', '/api/reports/sales_daily?from=' + since),
    api('GET', '/api/products'), api('GET', '/api/customers'), api('GET', '/api/suppliers'), api('GET', '/api/po'), api('GET', '/api/holds')]);
  const today = d.last14[d.last14.length - 1].date;  // the server's date, so ranges match how bills are stored
  const days = new Map(daily.rows.map(r => [r[0], {n: r[1], total: r[5], ret: r[6], net: r[7]}])), day = x => days.get(x) || {n: 0, total: 0, ret: 0, net: 0};
  if (DASH.preset) [DASH.from, DASH.to] = presetRange(DASH.preset, today);

  const hr = new Date().getHours(), greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  const out = products.filter(p => p.stock <= 0).length, low = products.filter(p => p.stock > 0 && p.stock <= p.reorder).length;
  const openPO = po.filter(o => o.status === 'open').length, owing = customers.filter(c => c.balance > .005).length, owed = suppliers.filter(s => s.balance > .005).length;
  const cats = new Set(products.map(p => p.category).filter(Boolean)).size;
  const MODE = {cash: ['Cash', '#a4de77'], upi: ['UPI', '#ffffff'], card: ['Card', '#7fb8f0'], bank: ['Bank', '#d6a6e8'], udhaar: ['Udhaar', '#f7a24f']};
  const modes = [...d.today_modes.map(m => [m.mode, m.v]), ...(d.today_credit > 0 ? [['udhaar', d.today_credit]] : [])].filter(m => m[1] > 0).map(([k, v]) => [...(MODE[k] || [k, '#c4e0d4']), v]);
  const yday = day(dadd(today, -1));
  const act = (icon, label, onclick) => `<button class="qa" onclick="${onclick}"><span class="qi">${ic(icon, 20)}</span><b>${label}</b></button>`;
  const nowTile = (label, v, sub, icon, tone, attrs) => `<a class="kpi ${tone}" data-tilt ${attrs}><div class="top"><span class="l">${label}</span><span class="kic">${ic(icon, 18)}</span></div><div class="v">${counter(v, '', 'now-' + label)}</div><div class="s">${sub}</div></a>`;
  const stockLink = v => `href="#products" onclick="event.preventDefault();goDo('products', () => stockFilter('${v}'))"`;

  main.innerHTML = `<div class="ph dhead"><div><h1><span>${greet}</span>, ${esc((ME.name || ME.user).split(' ')[0])}</h1><p>Your shop at a glance.</p></div><div id="drange"></div></div>
  <div class="qas" role="group" aria-label="What do you want to do?">${act('pos', 'Make a bill', "location.hash='#pos'")}${act('purchases', 'Stock arrived ', "goDo('purchases', () => purchaseForm())")}
    ${act('customers', 'Collect udhaar', "goDo('customers', () => { const c = document.querySelector('#cdue'); if (c) { c.checked = true; c.dispatchEvent(new Event('change')); } })")}
    ${act('expenses', 'Add expense', "goDo('expenses', () => $('#eadd').click())")}${act('products', 'Add a new product', 'productForm()')}${act('register', 'Close the day ', "location.hash='#register'")}</div>
  ${d.register ? '' : `<div class="note">${ic('alert')}<span>The cash box is not started today.</span><a href="#register">Start the day</a></div>`}
  <div class="dtop">
    <section class="today" aria-label="Today's revenue"><div class="awning"></div>
      <div class="l"><span>Today's revenue</span><span>${dshort(today)}</span></div>
      <div class="v">${counter(d.today_sales.v, 'money', 'today')}</div>
      <div class="cmp">${yday.total > 0 ? delta(d.today_sales.v, yday.total, 'against all of yesterday') : '<span>No sales yesterday to compare with</span>'}</div>
      <div class="facts"><div><span>Bills</span><b>${inr(d.today_sales.n)}</b></div><div><span>Average bill</span><b>${d.today_sales.n ? rup(d.today_sales.v / d.today_sales.n) : '–'}</b></div><div><span>Yesterday</span><b>${rup(yday.total)}</b></div></div>
      <div class="split">${modes.length ? `<div class="bar">${modes.map(m => `<i style="flex:${m[2]};background:${m[1]}" title="${m[0]}"></i>`).join('')}</div><div class="keys">${modes.map(m => `<span><i style="background:${m[1]}"></i><span>${esc(m[0])}</span><b>${rup(m[2])}</b></span>`).join('')}</div>` : '<div class="keys"><span>No sales yet today</span></div>'}</div>
    </section>
    <div class="kpis" id="dkpi">${skeletonTiles(4)}</div>
  </div>
  <div class="kpis now">
    ${nowTile('Total products', products.length, `<span>in</span> ${cats} <span>${cats === 1 ? 'category' : 'categories'}</span>`, 'products', '', 'href="#products"')}
    ${nowTile('Low stock', low, low ? '<span>Reorder soon</span>' : '<span>All well stocked</span>', 'alert', low ? 't-amber' : 't-green', stockLink('low'))}
    ${nowTile('Out of stock', out, out ? '<span>Cannot be sold now</span>' : '<span>Nothing has run out</span>', 'boxx', out ? 't-red' : 't-green', stockLink('out'))}
    ${nowTile('Pending orders', openPO + holds.length, `${openPO} <span>from suppliers</span>, ${holds.length} <span>on hold</span>`, 'orders', 't-blue', 'href="#orders"')}
    ${nowTile('Total customers', customers.length, `${owing} <span>with udhaar</span>`, 'customers', 't-violet', 'href="#customers"')}
    ${nowTile('Total suppliers', suppliers.length, `${owed} <span>to be paid</span>`, 'suppliers', '', 'href="#suppliers"')}
  </div>
  <div class="dgrid" id="dgrid"></div>`;
  countUp(main);

  /* ---- cards below the fold: drawn when they scroll into view ---- */
  const grid = $('#dgrid'), CARDS = {};
  const io = window.IntersectionObserver && new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; io.unobserve(e.target); show(CARDS[e.target.dataset.id]); }), {rootMargin: '0px 0px -40px'});
  const show = c => { c.seen = true; c.box.classList.add('in'); if (c.ready) draw(c); };
  const draw = c => { const b = c.box.querySelector('.cc-b'); b.classList.remove('busy'); b.onpointermove = b.onpointerover = b.onpointerleave = null; if (b._ro) { b._ro.disconnect(); b._ro = null; }
    c.asTable && c.table ? b.innerHTML = `<div class="dtable">${c.table()}</div>` : c.draw(b); };
  const card = (id, span, title, sub, opt) => {
    const c = CARDS[id] = {...opt, ready: !opt.ranged}, el = c.box = document.createElement('section');
    el.className = `card reveal s${span}`; el.dataset.id = id;
    el.innerHTML = `<div class="cc-h"><div><h3>${title}</h3><p class="sub">${sub}</p></div>${opt.seg ? `<div class="seg auto" role="group">${opt.seg.map(([k, t]) => `<button type="button" data-k="${k}" class="${DASH[opt.key] === k ? 'on' : ''}">${t}</button>`).join('')}</div>` : ''}${opt.head || ''}${opt.table ? `<button type="button" class="iconbtn tblbtn" aria-pressed="false" title="Show as table" aria-label="Show as table">${ic('table', 17)}</button>` : ''}</div><div class="cc-b">${opt.ranged ? sk(210, '100%', 'border-radius:12px') : ''}</div>`;
    grid.appendChild(el);
    if (opt.seg) el.querySelectorAll('.seg [data-k]').forEach(b => b.onclick = () => { DASH[opt.key] = b.dataset.k; el.querySelectorAll('.seg [data-k]').forEach(x => x.classList.toggle('on', x === b)); if (opt.subOf) el.querySelector('.sub').textContent = opt.subOf(); if (c.ready) draw(c); });
    const tb = el.querySelector('.tblbtn'); if (tb) tb.onclick = () => { c.asTable = !c.asTable; tb.setAttribute('aria-pressed', c.asTable); if (c.ready) draw(c); };
    if (io) io.observe(el); else show(c);
  };
  const tbl = (cols, rows) => table(cols, rows.map(r => `<tr>${r.map((v, i) => `<td class="${i ? 'r' : ''}">${esc(v)}</td>`).join('')}</tr>`).join(''));

  /* sales trend: own windows, because a month view of one week says nothing */
  const TREND = {day: ['Last 30 days', 30], week: ['Last 12 weeks', 12], month: ['Last 12 months', 12]};
  const trendRows = () => {
    const k = DASH.trend, n = TREND[k][1], rows = [];
    for (let i = n - 1; i >= 0; i--) {
      let a, b;
      if (k === 'day') a = b = dadd(today, -i);
      else if (k === 'week') { b = dadd(today, -7 * i); a = dadd(b, -6); }
      else { const t = dparse(today); a = dstr(new Date(t.getFullYear(), t.getMonth() - i, 1, 12)); b = dstr(new Date(t.getFullYear(), t.getMonth() - i + 1, 0, 12)); if (b > today) b = today; }
      const s = sum(a, b); rows.push({label: k === 'day' ? dshort(a) : k === 'week' ? dshort(b) : dparse(a).toLocaleDateString('en-IN', {month: 'short'}), title: drange(a, b), v: s.total, extra: [['Bills', inr(s.n)], ['Average bill', s.n ? rup(s.total / s.n) : '–']]});
    }
    return rows;
  };
  const sum = (a, b) => { const s = {n: 0, total: 0, ret: 0, net: 0}; days.forEach((v, k) => { if (k >= a && k <= b) for (const x in s) s[x] += v[x]; }); return s; };
  card('trend', 8, 'Sales', TREND[DASH.trend][0], {key: 'trend', seg: [['day', 'Daily'], ['week', 'Weekly'], ['month', 'Monthly']], subOf: () => TREND[DASH.trend][0],
    draw: b => { const r = trendRows(); r.some(x => x.v) ? Charts.area(b, r, {name: 'Sales', fmt: rup, label: 'Sales, ' + TREND[DASH.trend][0], height: 320}) : b.innerHTML = emptyBox('No sales in this time yet. Make a bill and it shows up here.', 'trend'); },
    table: () => tbl(['Period', ['Sales', 'r'], ['Bills', 'r'], ['Average bill', 'r']], trendRows().reverse().map(r => [r.title, rup(r.v), r.extra[0][1], r.extra[1][1]]))});

  let R = null;  // data of the chosen period
  const noSales = b => { b.innerHTML = emptyBox('No sales in this period. Try a longer one.', 'calendar'); };
  card('cats', 4, 'Sales by category', '', {ranged: 1, draw: b => R.cats.length ? Charts.donut(b, R.cats, {fmt: rup, short: tiny, label: 'Sales by category', mid: 'total'}) : noSales(b),
    table: () => tbl(['Category', ['Qty sold', 'r'], ['Sales', 'r'], ['Profit', 'r']], R.catRows.map(r => [r[0] === '(none)' ? 'No category' : r[0], qtyf(r[1]), rup(r[2]), rup(r[3])]))});
  card('rve', 7, 'Revenue and expenses', '', {ranged: 1, draw: b => { if (!R.buckets.some(x => x.v[0] || x.v[1])) return b.innerHTML = emptyBox('No sales or expenses in this period.', 'calendar');
    b.innerHTML = `<div class="legend"><span><i style="background:var(--c1)"></i><span>Revenue</span></span><span><i style="background:var(--c2)"></i><span>Expenses</span></span></div><div class="plot"></div>`;
    Charts.columns(b.lastChild, R.buckets, {series: [{name: 'Revenue', color: 'var(--c1)'}, {name: 'Expenses', color: 'var(--c2)'}], fmt: rup, label: 'Revenue and expenses'}); },
    table: () => tbl(['Period', ['Revenue', 'r'], ['Expenses', 'r']], R.buckets.map(x => [x.title, rup(x.v[0]), rup(x.v[1])]))});
  card('pnl', 5, 'Profit and loss', '', {ranged: 1, draw: b => R.sales || R.exp ? Charts.waterfall(b, R.steps, {fmt: rup, short: tiny, label: 'Profit and loss'}) : b.innerHTML = emptyBox('No sales or expenses in this period.', 'calendar'),
    table: () => tbl(['Particulars', ['Amount', 'r']], R.steps.map(s => [s.label, rup(s.v)]))});
  card('top', 5, 'Top-selling products', '', {ranged: 1, key: 'topBy', seg: [['rev', 'Sales'], ['qty', 'Quantity']],
    draw: b => { const i = DASH.topBy === 'qty' ? 1 : 3, l = R.top.slice().sort((x, y) => y[i] - x[i]).filter(r => r[i] > 0).slice(0, 7); l.length ? Charts.ranked(b, l.map(r => ({name: r[0], v: r[i], text: i === 1 ? qtyf(r[1]) : rup(r[3]), tip: [['Sales', rup(r[3])], ['Quantity', qtyf(r[1])], ['Profit', rup(r[4])]]}))) : noSales(b); },
    table: () => tbl(['Product', ['Qty sold', 'r'], ['Sales', 'r'], ['Profit', 'r']], R.top.slice(0, 25).map(r => [r[0], qtyf(r[1]), rup(r[3]), rup(r[4])]))});
  card('status', 4, 'Order status', '', {ranged: 1, key: 'orders', seg: [['bills', 'Bills'], ['po', 'Suppliers']],
    draw: b => { const l = DASH.orders === 'po' ? R.po : R.status, n = l.reduce((a, r) => a + r.v, 0); if (!n) return b.innerHTML = emptyBox(DASH.orders === 'po' ? 'No supplier orders in this period.' : 'No bills in this period.', 'orders');
      b.innerHTML = `<div class="pair"><div><span>${DASH.orders === 'po' ? 'Supplier orders' : 'Bills'}</span><b>${inr(n)}</b></div></div><div class="plot"></div>${DASH.orders !== 'po' && R.capped ? '<p class="mute sm">Based on the latest 500 bills of this period.</p>' : ''}`; Charts.split(b.querySelector('.plot'), l, {fmt: inr, label: 'Order status'}); }});
  /* stock right now */
  const okStock = products.length - low - out;
  card('inv', 3, 'Inventory', 'Right now', {draw: b => { if (!products.length) return b.innerHTML = emptyBox('No products yet.', 'products');
    b.innerHTML = `<div class="pair"><div><span>Stock value</span><b>${tiny(d.stock_value)}</b></div></div><div class="plot"></div>`; Charts.split(b.lastChild, [{name: 'In stock', v: okStock, color: 'var(--c1)'}, {name: 'Low stock', v: low, color: 'var(--c2)'}, {name: 'Out of stock', v: out, color: '#c62f2f'}], {fmt: inr, label: 'Products by stock level'}); }});
  const listCard = (id, span, title, sub, html, head) => card(id, span, title, sub, {head, draw: b => { b.innerHTML = html; }});
  listCard('low', 4, 'Low and out of stock', d.low_stock_count > d.low_stock.length ? `${d.low_stock.length} <span>of</span> ${d.low_stock_count}` : '<span>Reorder these first</span>',
    d.low_stock.map(p => `<div class="li"><span class="grow">${esc(p.name)}</span><span class="pill nc ${p.stock <= 0 ? 'x' : 'o'}">${qtyf(p.stock)} ${esc(p.unit)}</span><span class="sm mute nw">min ${qtyf(p.reorder)}</span></div>`).join('') || emptyBox('All products are well stocked', 'check'),
    d.low_stock.length ? '<button class="btn sm" onclick="poForm(true)">Order these</button>' : '');
  listCard('exp', 4, 'Expiring soon', 'In the next 30 days', d.expiring.map(p => { const dl = ddays(today, p.expiry) - 1; return `<div class="li"><span class="grow">${esc(p.name)}<br><span class="sm mute">${esc(p.batch_no || 'no batch')}${WH.length > 1 ? ', ' + esc(p.warehouse) : ''}</span></span><span class="pill nc ${dl <= 7 ? 'x' : 'o'}">${dl < 0 ? 'expired' : dl === 0 ? 'today' : dl + ' days'}</span><span class="sm mute nw">${qtyf(p.stock)} left</span></div>`; }).join('') || emptyBox('Nothing expiring soon', 'check'));
  listCard('debt', 4, 'Top udhaar', '<a href="#customers">All customers</a>', `<div class="pair"><div><span>To collect</span><b>${tiny(d.customer_dues)}</b></div><div><span>You owe suppliers</span><b>${tiny(d.supplier_dues)}</b></div></div>` +
    (d.top_debtors.map(c => `<div class="li"><span class="grow">${esc(c.name)}</span><span class="warn">${rup(c.balance)}</span>${c.phone ? `<a class="btn sm" target="_blank" aria-label="Send WhatsApp reminder" title="Send WhatsApp reminder" href="${waLink(c.phone, `Namaste ${c.name}, ${CFG.shop_name} par aapka ${money(c.balance)} baaki hai. Kripya jald bhugtan karein. Dhanyavaad!`)}">${ic('whatsapp', 15)}</a>` : ''}</div>`).join('') || emptyBox('No pending udhaar', 'check')));

  /* ---- everything that follows the chosen dates ---- */
  const load = guard(async () => {
    const seq = ++DASH.seq, {from, to} = DASH, n = ddays(from, to), pTo = dadd(from, -1), pFrom = dadd(from, -n), q = `from=${from}&to=${to}`, rep = k => api('GET', `/api/reports/${k}?${q}`);
    Object.values(CARDS).forEach(c => { if (c.ranged && c.ready) c.box.querySelector('.cc-b').classList.add('busy'); });
    const older = pFrom < since ? api('GET', `/api/reports/sales_daily?from=${pFrom}&to=${dadd(since, -1)}`).then(r => r.rows.forEach(x => days.set(x[0], {n: x[1], total: x[5], ret: x[6], net: x[7]}))) : null;
    const [pnl, pp, prod, cat, exp, sales] = await Promise.all([rep('pnl'), api('GET', `/api/reports/pnl?from=${pFrom}&to=${pTo}`), rep('sales_product'), rep('sales_category'), api('GET', '/api/expenses?' + q), api('GET', '/api/sales?' + q), older]);
    if (seq !== DASH.seq || !grid.isConnected) return;
    const val = (r, k) => (r.rows.find(x => x[0] === k) || [0, 0])[1], cur = sum(from, to), prev = sum(pFrom, pTo), against = '<span>vs</span> ' + drange(pFrom, pTo);
    const gp = val(pnl, 'GROSS PROFIT'), np = val(pnl, 'NET PROFIT'), net = val(pnl, 'Net sales'), ex = -val(pnl, 'Total expenses'), cogs = -val(pnl, 'Cost of goods sold');
    const tile = (label, v, fmt, sub, icon, tone, p) => `<div class="kpi ${tone}" data-tilt><div class="top"><span class="l">${label}</span><span class="kic">${ic(icon, 19)}</span></div><div class="v ${v < 0 ? 'low' : ''}">${counter(v, fmt, 'r-' + label)}</div><div class="s">${delta(v, p, against)}</div><div class="s">${sub}</div></div>`;
    $('#dkpi').innerHTML = tile('Total sales', cur.total, 'short', cur.ret ? `${rup(cur.ret)} <span>returned</span>` : '<span>No returns</span>', 'sales', '', prev.total) +
      tile('Total orders', cur.n, '', cur.n ? `<span>Average bill</span> ${rup(cur.total / cur.n)}` : '<span>No bills in this period</span>', 'pos', 't-blue', prev.n) +
      tile('Gross profit', gp, 'short', net ? `${(gp / net * 100).toFixed(1)}% <span>of sales before GST</span>` : '<span>Sales minus buying price</span>', 'trend', 't-green', val(pp, 'GROSS PROFIT')) +
      tile('Net profit', np, 'short', `<span>After</span> ${rup(ex)} <span>expenses</span>`, 'wallet', np < 0 ? 't-red' : 't-amber', val(pp, 'NET PROFIT'));
    countUp($('#dkpi'));
    /* buckets sized so the bars stay readable */
    const size = n <= 31 ? 'day' : n <= 120 ? 'week' : 'month', B = [];
    for (let a = from; a <= to;) { const t = dparse(a); let b = size === 'day' ? a : size === 'week' ? dadd(a, 6) : dstr(new Date(t.getFullYear(), t.getMonth() + 1, 0, 12)); if (b > to) b = to; B.push({a, b, label: size === 'month' ? t.toLocaleDateString('en-IN', {month: 'short'}) : dshort(a), title: drange(a, b), v: [sum(a, b).net, 0]}); a = dadd(b, 1); }
    exp.items.forEach(e => { const b = B.find(x => e.date >= x.a && e.date <= x.b); if (b) b.v[1] += e.amount; });
    /* a category keeps its colour while the dates change */
    const cr = cat.rows.filter(r => r[2] > 0), topC = cr.slice(0, 5), PAL = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)'], used = new Set(topC.map(r => DASH.catColor[r[0]]).filter(Boolean));
    topC.forEach(r => { if (!DASH.catColor[r[0]]) { const c = PAL.find(x => !used.has(x)); DASH.catColor[r[0]] = c; used.add(c); } });
    const seen = new Set(); topC.forEach(r => { let c = DASH.catColor[r[0]]; if (seen.has(c)) { c = PAL.find(x => !used.has(x)) || PAL.find(x => !seen.has(x)); DASH.catColor[r[0]] = c; } seen.add(c); used.add(c); });
    const rest = cr.slice(5).reduce((a, r) => a + r[2], 0), st = {paid: 0, due: 0, ret: 0, x: 0};
    sales.forEach(s => { st[s.status === 'cancelled' ? 'x' : s.returned > 0 ? 'ret' : s.total - s.paid > .005 ? 'due' : 'paid']++; });
    const pos = po.filter(o => o.date >= from && o.date <= to), cnt = s => pos.filter(o => o.status === s).length;
    R = {sales: cur.total, exp: ex, buckets: B, top: prod.rows, catRows: cat.rows, capped: sales.length >= 500,
      cats: [...topC.map(r => ({name: r[0] === '(none)' ? 'No category' : r[0], v: r[2], color: DASH.catColor[r[0]]})), ...(rest > 0 ? [{name: 'Others', v: rest, color: 'var(--c6)'}] : [])],
      steps: [{label: 'Net sales', v: net, total: 1, note: ['Before GST, after returns', '']}, {label: 'Goods cost', v: -cogs}, {label: 'Gross profit', v: gp, total: 1}, {label: 'Expenses', v: -ex}, {label: 'Net profit', v: np, total: 1}],
      status: [{name: 'Paid in full', v: st.paid, color: 'var(--c1)'}, {name: 'Sold on udhaar', v: st.due, color: 'var(--c2)'}, {name: 'With returns', v: st.ret, color: 'var(--c3)'}, {name: 'Cancelled', v: st.x, color: 'var(--c6)'}],
      po: [{name: 'Received', v: cnt('received'), color: 'var(--c1)'}, {name: 'Waiting for delivery', v: cnt('open'), color: 'var(--c2)'}, {name: 'Cancelled', v: cnt('cancelled'), color: 'var(--c6)'}]};
    Object.values(CARDS).forEach(c => { if (!c.ranged) return; c.ready = true; c.box.querySelector('.sub').textContent = drange(from, to); if (c.seen) draw(c); });
  });
  rangePicker($('#drange'), {from: DASH.from, to: DASH.to, today, onChange: (a, b) => { DASH.preset = Object.keys(PRESETS).find(k => { const r = presetRange(k, today); return r[0] === a && r[1] === b; }) || ''; DASH.from = a; DASH.to = b; load(); }});
  load();
}
const skeletonTiles = n => Array(n).fill(`<div class="kpi">${sk(16, '55%')}${sk(32, '70%', 'margin:16px 0 12px')}${sk(14, '85%')}</div>`).join('');
