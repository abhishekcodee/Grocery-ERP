/* Grocery ERP - interaction layer: motion, data grids, date-range picker, tooltips.
   No dependencies. Everything respects the "reduce motion" system setting. */
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)');
const store = {get: k => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} }};

/* ---------- numbers that count up ---------- */
/* <b data-count="1234.5" data-fmt="money">: markup already holds the final text, so nothing is lost without animation */
const COUNT_FMT = {};
const COUNTED = {};  // last value shown per data-key, so a refresh counts on from there
function countUp(root) {
  root.querySelectorAll('[data-count]').forEach(el => {
    const to = +el.dataset.count, fmt = COUNT_FMT[el.dataset.fmt] || (n => Math.round(n).toLocaleString('en-IN')), key = el.dataset.key;
    const from = key && COUNTED[key] != null ? COUNTED[key] : 0;
    if (key) COUNTED[key] = to;
    el.removeAttribute('data-count');
    const last = fmt(to);
    if (REDUCED.matches || document.hidden || from === to) { el.textContent = last; return; }
    const t0 = performance.now(), ms = 1000;
    const step = t => {
      if (!el.isConnected) return;
      const p = Math.min(1, Math.max(0, (t - t0) / ms)), e = 1 - Math.pow(2, -10 * p);
      el.textContent = p >= 1 ? last : fmt(from + (to - from) * e);
      if (p < 1) requestAnimationFrame(step);
    };
    el.textContent = fmt(from);
    requestAnimationFrame(step);
    setTimeout(() => { if (el.isConnected) el.textContent = last; }, ms + 400);  // tab was in the background: rAF is paused
  });
}

/* ---------- gliding highlight for tabs, segmented buttons and the sidebar ---------- */
function glide(box) {
  if (box._gl) return box._gl();
  const gl = document.createElement('span'); gl.className = 'gl still'; gl.setAttribute('aria-hidden', 'true');
  box.appendChild(gl); box.classList.add('has-gl');
  const place = () => {
    const on = box.querySelector('.on:not(.gl)');
    if (!on || !on.offsetWidth) { gl.style.opacity = 0; return; }
    gl.style.opacity = 1; gl.style.width = on.offsetWidth + 'px'; gl.style.height = on.offsetHeight + 'px';
    gl.style.transform = `translate(${on.offsetLeft}px,${on.offsetTop}px)`;
  };
  box._gl = place; place();
  requestAnimationFrame(() => requestAnimationFrame(() => gl.classList.remove('still')));
  new MutationObserver(ms => { if (ms.some(m => m.target !== gl)) place(); }).observe(box, {subtree: true, attributes: true, attributeFilter: ['class']});
  if (window.ResizeObserver) new ResizeObserver(place).observe(box);
  return place;
}

/* ---------- pointer effects ---------- */
const FINE = matchMedia('(hover: hover) and (pointer: fine)');
document.addEventListener('pointermove', e => {  // subtle 3D tilt that follows the pointer
  if (!FINE.matches || REDUCED.matches || !e.target.closest) return;
  const c = e.target.closest('[data-tilt]'); if (!c) return;
  const r = c.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
  c.style.setProperty('--ry', (x * 7).toFixed(2) + 'deg'); c.style.setProperty('--rx', (-y * 7).toFixed(2) + 'deg');
}, {passive: true});
document.addEventListener('pointerout', e => {
  const c = e.target.closest && e.target.closest('[data-tilt]');
  if (c && !c.contains(e.relatedTarget)) { c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); }
});
document.addEventListener('pointerdown', e => {  // ripple from the point that was pressed
  const b = e.target.closest && e.target.closest('.btn, .qa'); if (!b || b.disabled || REDUCED.matches || !b.animate) return;
  const r = b.getBoundingClientRect(), s = document.createElement('span'), d = Math.max(r.width, r.height) * 2.2;
  s.className = 'ripple'; s.style.cssText = `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px;width:${d}px;height:${d}px`;
  b.appendChild(s);
  s.animate([{transform: 'translate(-50%,-50%) scale(0)', opacity: .25}, {transform: 'translate(-50%,-50%) scale(1)', opacity: 0}], {duration: 550, easing: 'ease-out'}).onfinish = () => s.remove();
});
/* labels for the collapsed sidebar */
(() => {
  const tt = document.createElement('div'); tt.id = 'tt'; tt.setAttribute('role', 'tooltip'); document.body.appendChild(tt);
  const show = e => {
    const a = document.body.classList.contains('nav-collapsed') && innerWidth > 960 && e.target.closest && e.target.closest('#nav .menu a');
    if (!a) return tt.classList.remove('on');
    const r = a.getBoundingClientRect(); tt.textContent = a.textContent.trim(); tt.style.left = r.right + 14 + 'px'; tt.style.top = r.top + r.height / 2 - 15 + 'px'; tt.classList.add('on');
  };
  document.addEventListener('mouseover', show); document.addEventListener('focusin', show); document.addEventListener('click', () => tt.classList.remove('on'));
})();
addEventListener('scroll', () => { const t = document.querySelector('.topbar'); if (t) t.classList.toggle('stuck', scrollY > 6); }, {passive: true});

/* ---------- thin loading bar while requests are running ---------- */
const progress = (() => {
  const el = document.createElement('div'); el.id = 'progress'; el.innerHTML = '<i></i>'; document.body.appendChild(el);
  const bar = el.firstChild; let n = 0, v = 0, timer, delay;
  const set = x => { v = x; bar.style.transform = `scaleX(${x})`; };
  return {
    start() { if (n++) return; delay = setTimeout(() => { set(.12); el.classList.add('on'); timer = setInterval(() => set(v + (.92 - v) * .12), 260); }, 180); },
    done() { if (--n > 0) return; n = 0; clearTimeout(delay); clearInterval(timer); if (!el.classList.contains('on')) return; set(1); setTimeout(() => { if (n) return; el.classList.remove('on'); setTimeout(() => n || set(0), 300); }, 220); },
  };
})();

/* ---------- loading skeletons ---------- */
const sk = (h, w = '100%', extra = '') => `<div class="sk" style="height:${h}px;width:${w};${extra}"></div>`;
function skeleton(page) {
  const head = `<div style="margin:8px 0 22px">${sk(28, '230px')}${sk(16, '340px', 'margin-top:9px;max-width:80%')}</div>`;
  const cells = (n, h) => Array(n).fill(sk(h, '100%', 'border-radius:14px')).join('');
  const body = page === 'dashboard' ? `<div class="skgrid qas">${cells(6, 58)}</div><div class="dtop">${sk(330, '100%', 'border-radius:20px')}<div class="kpis">${cells(4, 157)}</div></div><div class="kpis now">${cells(6, 116)}</div>`
    : page === 'pos' ? `<div class="pos"><div>${sk(50, '100%', 'border-radius:13px;margin-bottom:14px')}<div class="pgrid">${cells(12, 140)}</div></div>${sk(520, '100%', 'border-radius:20px')}</div>`
    : ['settings', 'help', 'godowns', 'categories', 'register', 'paccount'].includes(page) ? `<div class="grid g2">${cells(4, 210)}</div>`
    : `${sk(42, '100%', 'border-radius:10px;margin-bottom:14px')}<div class="card" style="display:grid;gap:18px">${Array(9).fill(0).map((_, i) => sk(18, 96 - (i * 13) % 34 + '%')).join('')}</div>`;
  return `<div class="skel" role="status"><span class="sr">Loading…</span>${page === 'pos' ? '' : head}${body}</div>`;
}

/* ---------- data grids: sorting, pages, card layout on phones ---------- */
const GRID = {};  // sort order and page of each list, kept while the list reloads
const cellNum = td => { const m = td.textContent.replace(/−/g, '-').match(/-?\s*₹?\s*-?[\d,]*\.?\d+/); return m ? parseFloat(m[0].replace(/[₹,\s]/g, '')) : -Infinity; };
function enhanceTable(t) {
  if (t._en || !t.closest('.card.tw')) return;
  t._en = true;
  const all = [...t.rows], hd = all[0]; if (!hd || !hd.cells.length || hd.cells[0].tagName !== 'TH') return;
  hd.classList.add('hd');
  const box = t.closest('.card.tw'), body = all.slice(1), fixed = body.filter(r => r.classList.contains('b')), rows = body.filter(r => !r.classList.contains('b'));
  if (!body.length) { t.hidden = true; return; }
  const wrap = document.createElement('div'); wrap.className = 'tscroll'; t.before(wrap); wrap.appendChild(t);
  /* phones: every row becomes a small card, labelled from the header */
  const heads = [...hd.cells].map(c => c.querySelector('input') ? '' : c.textContent.trim()), pick = !!hd.cells[0].querySelector('input');
  t.classList.add('stack'); hd.classList.toggle('pick', pick);
  body.forEach(r => [...r.cells].forEach((td, i) => {
    if (heads[i]) td.dataset.l = heads[i];
    if (pick && i === 0) td.classList.add('pickc'); else if (i === (pick ? 1 : 0)) td.classList.add('lead');
    else if (!heads[i]) td.classList.add('go');
    if (!td.textContent.trim() && !td.children.length) td.classList.add('nil');
  }));
  if (t.closest('[data-plain]')) return;
  const key = location.hash + '|' + (box.id || '') + '|' + heads.join(), st = GRID[key] || (GRID[key] = {page: 0, col: -1, dir: 1, n: rows.length});
  if (Math.abs(st.n - rows.length) > 1) st.page = 0;
  st.n = rows.length;
  const order = rows.slice(), par = hd.parentNode;
  let shown = order;
  const sort = () => {
    [...hd.cells].forEach((c, i) => { if (i === st.col) c.setAttribute('aria-sort', st.dir > 0 ? 'ascending' : 'descending'); else c.removeAttribute('aria-sort'); });
    shown = order.slice();
    if (st.col >= 0) {
      const num = hd.cells[st.col].classList.contains('r'), v = new Map(shown.map(r => { const td = r.cells[st.col]; return [r, !td ? '' : num ? cellNum(td) : td.textContent.trim().toLowerCase()]; }));
      shown.sort((a, b) => { const x = v.get(a), y = v.get(b); return st.dir * (num ? (x === y ? 0 : x < y ? -1 : 1) : x.localeCompare(y, undefined, {numeric: true})); });
    }
    [...shown, ...fixed].forEach(r => par.appendChild(r));
  };
  const pager = document.createElement('div'); pager.className = 'pager';
  const draw = () => {
    const size = +store.get('page_size') || 25, pages = Math.max(1, Math.ceil(rows.length / size)); st.page = Math.min(st.page, pages - 1);
    const a = st.page * size, b = Math.min(rows.length, a + size);
    shown.forEach((r, i) => { r.hidden = i < a || i >= b; });
    if (rows.length <= 10) return;
    const nums = [...new Set([0, st.page - 1, st.page, st.page + 1, pages - 1])].filter(p => p >= 0 && p < pages).sort((x, y) => x - y);
    pager.innerHTML = `<span><span>${a + 1}–${b}</span> <span>of</span> <span>${rows.length.toLocaleString('en-IN')}</span></span><span class="sp"></span>
      <select aria-label="Rows per page">${[[10, '10 per page'], [25, '25 per page'], [50, '50 per page'], [100, '100 per page'], [99999, 'Show all']].map(([v, l]) => `<option value="${v}" ${v === size ? 'selected' : ''}>${l}</option>`).join('')}</select>` +
      (pages > 1 ? `<div class="pg"><button type="button" data-g="${st.page - 1}" ${st.page ? '' : 'disabled'} aria-label="Previous page">${ic('left', 16)}</button>${nums.map((p, i) => (i && p - nums[i - 1] > 1 ? '<span>…</span>' : '') + `<button type="button" data-g="${p}" class="${p === st.page ? 'on' : ''}" ${p === st.page ? 'aria-current="page"' : ''}>${p + 1}</button>`).join('')}<button type="button" data-g="${st.page + 1}" ${st.page < pages - 1 ? '' : 'disabled'} aria-label="Next page">${ic('right', 16)}</button></div>` : '');
    pager.querySelector('select').onchange = e => { store.set('page_size', e.target.value); st.page = 0; draw(); };
    pager.querySelectorAll('[data-g]').forEach(x => x.onclick = () => {
      st.page = +x.dataset.g; draw();
      if (t.animate && !REDUCED.matches) t.animate([{opacity: .25, transform: 'translateY(6px)'}, {opacity: 1, transform: 'none'}], {duration: 240, easing: 'ease-out'});
      if (box.getBoundingClientRect().top < 0) box.scrollIntoView({behavior: REDUCED.matches ? 'auto' : 'smooth', block: 'start'});
    });
  };
  if (rows.length > 1) [...hd.cells].forEach((c, i) => {
    if (!heads[i]) return;
    c.dataset.sort = ''; c.tabIndex = 0;
    const go = () => { if (st.col !== i) { st.col = i; st.dir = c.classList.contains('r') ? -1 : 1; } else if (st.dir === (c.classList.contains('r') ? -1 : 1)) st.dir = -st.dir; else st.col = -1; st.page = 0; sort(); draw(); };
    c.onclick = go; c.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
  });
  if (rows.length > 10) wrap.after(pager);
  if (st.col >= 0) sort();
  draw();
}
/* table markup for printing: every row, no page controls */
function printable(el) {
  const c = el.cloneNode(true);
  c.querySelectorAll('.pager, .empty').forEach(x => x.remove());
  c.querySelectorAll('[hidden]').forEach(x => { x.hidden = false; });
  return c.innerHTML;
}

/* ---------- upgrade markup as it appears ---------- */
function enhance(root) {
  if (root.nodeType !== 1) return;
  const each = (s, fn) => { if (root.matches(s)) fn(root); root.querySelectorAll(s).forEach(fn); };
  each('.tabs, .seg', glide); each('table', enhanceTable);
}
new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(enhance))).observe(document.body, {childList: true, subtree: true});

/* ---------- date ranges ---------- */
const dstr = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dparse = s => new Date(s + 'T12:00');
const dadd = (s, n) => { const d = dparse(s); d.setDate(d.getDate() + n); return dstr(d); };
const ddays = (a, b) => Math.round((dparse(b) - dparse(a)) / 864e5) + 1;
const dshort = (s, y) => dparse(s).toLocaleDateString('en-IN', {day: 'numeric', month: 'short', ...(y ? {year: 'numeric'} : {})});
const drange = (a, b) => { const y = a.slice(0, 4) !== b.slice(0, 4); return a === b ? dshort(a) : a.slice(0, 7) === b.slice(0, 7) ? +a.slice(8) + '–' + dshort(b) : dshort(a, y) + ' – ' + dshort(b, y); };
const PRESETS = {today: 'Today', yday: 'Yesterday', 7: 'Last 7 days', 30: 'Last 30 days', month: 'This month', lmonth: 'Last month', fy: 'This financial year', all: 'All dates'};
function presetRange(k, t) {
  const d = dparse(t);
  if (k === 'yday') return [dadd(t, -1), dadd(t, -1)];
  if (k === '7' || k === '30') return [dadd(t, 1 - k), t];
  if (k === 'month') return [t.slice(0, 8) + '01', t];
  if (k === 'lmonth') return [dstr(new Date(d.getFullYear(), d.getMonth() - 1, 1, 12)), dstr(new Date(d.getFullYear(), d.getMonth(), 0, 12))];
  if (k === 'fy') return [(d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1) + '-04-01', t];
  if (k === 'all') return ['', ''];
  return [t, t];
}
/* opts: {from, to, today, all (offer "All dates"), left, onChange(from, to)} */
function rangePicker(host, opts) {
  const today = opts.today || dstr(new Date());
  let from = opts.from, to = opts.to, pend = null, view;
  const keys = ['today', 'yday', '7', '30', 'month', 'lmonth', 'fy', ...(opts.all ? ['all'] : [])];
  const which = () => keys.find(k => { const r = presetRange(k, today); return r[0] === from && r[1] === to; });
  host.className = 'rp' + (opts.left ? ' left' : '');
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn rp-b'; btn.setAttribute('aria-haspopup', 'dialog'); host.replaceChildren(btn);
  let pop = null;
  const label = () => { const k = which(); btn.innerHTML = `${ic('calendar', 17)}<span>${k ? PRESETS[k] : 'Dates'}</span>${from && k !== 'today' && k !== 'yday' ? `<span class="dt">${drange(from, to)}</span>` : ''}<span class="car">${ic('down', 14)}</span>`; };
  const close = f => { if (!pop) return; pop.remove(); pop = null; pend = null; host.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', outside, true); if (f) btn.focus(); };
  const outside = e => { if (!host.contains(e.target)) close(); };
  const pickRange = (a, b) => { from = a; to = b; label(); close(true); opts.onChange(a, b); };
  const draw = () => {
    const y = view.getFullYear(), m = view.getMonth(), lead = (new Date(y, m, 1).getDay() + 6) % 7, n = new Date(y, m + 1, 0).getDate(), k = pend ? '' : which();
    const a = pend || from, b = pend || to;
    pop.innerHTML = `<div class="rp-p">${keys.map(x => `<button type="button" data-k="${x}" class="${x === k ? 'on' : ''}">${PRESETS[x]}</button>`).join('')}</div>
      <div class="rp-c"><div class="rp-m"><button type="button" class="iconbtn" data-m="-1" aria-label="Previous month">${ic('left', 16)}</button><span>${view.toLocaleDateString('en-IN', {month: 'long', year: 'numeric'})}</span><button type="button" class="iconbtn" data-m="1" aria-label="Next month">${ic('right', 16)}</button></div>
      <div class="rp-g">${['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].map(d => `<span>${d}</span>`).join('')}${'<i></i>'.repeat(lead)}${Array.from({length: n}, (_, i) => { const d = dstr(new Date(y, m, i + 1, 12)); return `<button type="button" data-d="${d}" ${d > today ? 'disabled' : ''} aria-label="${dshort(d, 1)}" class="${a && d >= a && d <= b ? 'in' : ''} ${d === a ? 'a' : ''} ${d === b ? 'z' : ''} ${d === today ? 'now' : ''}">${i + 1}</button>`; }).join('')}</div>
      <p class="rp-h">${pend ? 'Now pick the last day' : 'Pick the first day, then the last day'}</p></div>`;
  };
  btn.onclick = () => {
    if (pop) return close();
    view = dparse((to || today).slice(0, 8) + '01');
    pop = document.createElement('div'); pop.className = 'pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Choose dates'); host.appendChild(pop); host.classList.add('open'); btn.setAttribute('aria-expanded', 'true');
    draw(); document.addEventListener('pointerdown', outside, true);
    pop.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.k) return pickRange(...presetRange(b.dataset.k, today));
      if (b.dataset.m) { view.setMonth(view.getMonth() + +b.dataset.m); return draw(); }
      const d = b.dataset.d;
      if (!pend) { pend = d; draw(); const x = pop.querySelector(`[data-d="${d}"]`); if (x) x.focus(); } else { const s = pend; pickRange(s < d ? s : d, s < d ? d : s); }
    };
  };
  host.addEventListener('keydown', e => { if (e.key === 'Escape' && pop) { e.stopPropagation(); close(true); } });
  label();
}
/* put a range picker in place of two date inputs; page code keeps reading the inputs */
function attachRange(fromSel, toSel, onChange, opts = {}) {
  const a = document.querySelector(fromSel), b = document.querySelector(toSel), host = document.createElement('div');
  a.type = b.type = 'hidden'; a.before(host);
  rangePicker(host, {from: a.value, to: b.value, left: true, ...opts, onChange: (f, t) => { a.value = f; b.value = t; onChange(); }});
}
