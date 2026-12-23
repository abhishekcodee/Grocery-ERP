/* Grocery ERP - small SVG / HTML chart library. Real rows in, interactive chart out.
   Every chart: hover + keyboard tooltip, animated entry (once), redraw on resize. */
const Charts = (() => {
  const E = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
  const axis = n => { const a = Math.abs(n), s = n < 0 ? '−' : ''; const f = (v, u) => s + '₹' + (+v.toFixed(1)) + u; return a >= 1e7 ? f(a / 1e7, 'Cr') : a >= 1e5 ? f(a / 1e5, 'L') : a >= 1e4 ? f(a / 1e3, 'k') : s + '₹' + Math.round(a).toLocaleString('en-IN'); };
  const ticks = (lo, hi, n = 4) => {
    if (hi <= lo) hi = lo + 1;
    const raw = (hi - lo) / n, p = Math.pow(10, Math.floor(Math.log10(raw))), step = [1, 2, 2.5, 5, 10].map(m => m * p).find(s => s >= raw), out = [];
    for (let v = Math.floor(lo / step + 1e-9) * step; v < hi + step - 1e-9; v += step) out.push(+v.toFixed(6));
    return out;
  };
  /* shared tooltip */
  const tipEl = document.createElement('div'); tipEl.id = 'ctip'; tipEl.setAttribute('role', 'status'); document.body.appendChild(tipEl);
  const tip = {
    show(x, y, title, rows) {
      tipEl.innerHTML = `<div class="t">${title}</div>${rows.map(([c, n, v]) => `<div class="r">${c ? `<i style="background:${c}"></i>` : ''}<span>${E(n)}</span><b>${E(v)}</b></div>`).join('')}`;
      const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
      tipEl.style.transform = `translate(${Math.round(Math.max(8, Math.min(innerWidth - w - 8, x + 14 + w > innerWidth - 8 ? x - w - 14 : x + 14)))}px,${Math.round(Math.max(8, Math.min(innerHeight - h - 8, y - h - 12)))}px)`;
      tipEl.classList.add('on');
    },
    hide() { tipEl.classList.remove('on'); },
  };
  addEventListener('scroll', tip.hide, true); addEventListener('hashchange', tip.hide);
  /* draw now (animated when first seen) and again when the box changes width */
  function mount(el, draw) {
    if (el._ro) el._ro.disconnect();
    let w = 0;
    const go = anim => { w = el.clientWidth; if (w) { el.classList.toggle('anim', anim); draw(w); } };
    go(true);
    if (window.ResizeObserver) { el._ro = new ResizeObserver(() => { if (Math.abs(el.clientWidth - w) > 1) go(!w); }); el._ro.observe(el); }
  }
  /* pointer + arrow keys over n equal slots */
  function slots(svg, n, x0, bw, W, onIdx, off) {
    let cur = -1;
    const at = (i, x, y) => { cur = i; onIdx(i, x, y); };
    svg.addEventListener('pointermove', e => { const r = svg.getBoundingClientRect(), i = Math.floor(((e.clientX - r.left) * W / r.width - x0) / bw); if (i < 0 || i >= n) { cur = -1; off(); tip.hide(); } else at(i, e.clientX, e.clientY); });
    svg.addEventListener('pointerleave', () => { cur = -1; off(); tip.hide(); });
    svg.addEventListener('blur', () => { off(); tip.hide(); });
    svg.addEventListener('keydown', e => {
      const d = {ArrowLeft: -1, ArrowRight: 1}[e.key]; if (!d) return; e.preventDefault();
      const i = cur < 0 ? (d > 0 ? 0 : n - 1) : Math.max(0, Math.min(n - 1, cur + d)), r = svg.getBoundingClientRect();
      at(i, r.left + (x0 + bw * (i + .5)) * r.width / W, r.top + r.height * .4);
    });
  }
  const svgOpen = (W, H, label) => `<svg class="ch-svg" viewBox="0 0 ${W} ${H}" height="${H}" tabindex="0" role="img" aria-label="${E(label)}. Use the left and right arrow keys to read values.">`;
  const grid = (ts, y, L, W) => ts.map(t => `<line class="${t === 0 ? 'ax' : 'g'}" x1="${L}" x2="${W}" y1="${y(t)}" y2="${y(t)}"/><text x="${L - 9}" y="${y(t) + 4}" text-anchor="end">${axis(t)}</text>`).join('');
  const xlabels = (rows, x, H, room) => { const every = Math.max(1, Math.ceil(rows.length * 52 / room)), last = rows.length - 1; return rows.map((r, i) => (last - i) % every ? '' : `<text x="${x(i)}" y="${H - 5}" text-anchor="middle" ${i === last ? 'class="ink"' : ''}>${E(r.label)}</text>`).join(''); };
  const round = (x, y, w, h, r) => { r = Math.min(r, w / 2, h); return `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`; };

  /* rows: [{label, title, v, extra: [[name, value]]}] */
  function area(el, rows, {name, fmt, label, height = 270}) {
    mount(el, W => {
      const H = height, L = 58, T = 12, B = 26, R = 8, ts = ticks(0, Math.max(...rows.map(r => r.v), 1)), top = ts[ts.length - 1], bw = (W - L - R) / rows.length;
      const x = i => L + bw * (i + .5), y = v => T + (H - T - B) * (1 - v / top);
      const pts = rows.map((r, i) => `${x(i).toFixed(1)} ${y(r.v).toFixed(1)}`), id = 'g' + Math.random().toString(36).slice(2, 8), n = rows.length - 1;
      el.innerHTML = svgOpen(W, H, label) + `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--c1)" stop-opacity=".2"/><stop offset="1" stop-color="var(--c1)" stop-opacity="0"/></linearGradient></defs>
        ${grid(ts, y, L, W)}<path class="area" fill="url(#${id})" d="M${x(0)} ${y(0)}L${pts.join('L')}L${x(n)} ${y(0)}Z"/><path class="ln" pathLength="1" stroke="var(--c1)" d="M${pts.join('L')}"/>
        <line class="cross" y1="${T}" y2="${H - B}" visibility="hidden"/><circle class="dot" r="5" cx="${x(n)}" cy="${y(rows[n].v)}" fill="var(--c1)" stroke="var(--surface)" stroke-width="2"/>${xlabels(rows, x, H, W - L)}</svg>`;
      const svg = el.firstChild, cross = svg.querySelector('.cross'), dot = svg.querySelector('.dot');
      const put = i => { dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(rows[i].v)); };
      slots(svg, rows.length, L, bw, W, (i, px, py) => { cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible'); put(i); tip.show(px, py, E(rows[i].title), [['var(--c1)', name, fmt(rows[i].v)], ...(rows[i].extra || []).map(e => ['', ...e])]); },
        () => { cross.setAttribute('visibility', 'hidden'); put(n); });
    });
  }
  /* rows: [{label, title, v: [a, b]}]; series: [{name, color}] */
  function columns(el, rows, {series, fmt, label, height = 250}) {
    mount(el, W => {
      const H = height, L = 58, T = 12, B = 26, R = 4, vals = rows.flatMap(r => r.v), ts = ticks(Math.min(0, ...vals), Math.max(...vals, 1)), lo = ts[0], hi = ts[ts.length - 1], bw = (W - L - R) / rows.length;
      const y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo)), k = series.length, w = Math.max(2, Math.min(20, (bw * .68 - 2 * (k - 1)) / k)), x = i => L + bw * (i + .5);
      el.innerHTML = svgOpen(W, H, label) + rows.map((r, i) => `<rect class="band" x="${L + bw * i}" y="${T}" width="${bw}" height="${H - T - B}" rx="6"/>`).join('') + grid(ts, y, L, W) +
        rows.map((r, i) => r.v.map((v, j) => { if (!v) return ''; const px = x(i) - (w * k + 2 * (k - 1)) / 2 + j * (w + 2), h = Math.max(1.5, Math.abs(y(v) - y(0))); return `<path class="bar ${v < 0 ? 'neg' : ''}" style="--i:${Math.min(i, 30)}" fill="${series[j].color}" d="${v < 0 ? `M${px} ${y(0)}h${w}v${h}h${-w}Z` : round(px, y(0) - h, w, h, 4)}"/>`; }).join('')).join('') + xlabels(rows, x, H, W - L) + '</svg>';
      const svg = el.firstChild, bands = svg.querySelectorAll('.band'), off = () => bands.forEach(b => b.classList.remove('on'));
      slots(svg, rows.length, L, bw, W, (i, px, py) => { off(); bands[i].classList.add('on'); tip.show(px, py, E(rows[i].title), series.map((s, j) => [s.color, s.name, fmt(rows[i].v[j])])); }, off);
    });
  }
  /* steps: [{label, v, total}] running total from left to right; totals stand on the baseline */
  function waterfall(el, steps, {fmt, short, label, height = 250}) {
    mount(el, W => {
      const H = height, T = 26, B = 40; let run = 0;
      const bars = steps.map(s => { const a = s.total ? 0 : run, b = s.total ? s.v : run + s.v; run = b; return {...s, a, b}; });
      const lo = Math.min(0, ...bars.map(b => Math.min(b.a, b.b))), hi = Math.max(1, ...bars.map(b => Math.max(b.a, b.b))), bw = W / bars.length, w = Math.min(64, bw * .62), y = v => T + (H - T - B) * (1 - (v - lo) / (hi - lo)), x = i => bw * (i + .5);
      const color = b => b.total ? (b.v < 0 ? 'var(--red)' : 'var(--c1)') : 'var(--c2)';
      el.innerHTML = svgOpen(W, H, label).replace('ch-svg', 'ch-svg nt') + `<line class="ax" x1="0" x2="${W}" y1="${y(0)}" y2="${y(0)}"/>` + bars.map((b, i) => {
        const t = Math.min(y(b.a), y(b.b)), h = Math.max(2, Math.abs(y(b.a) - y(b.b)));
        return `<rect class="band" x="${bw * i}" y="0" width="${bw}" height="${H - B + 4}" rx="8"/><rect class="bar ${b.v < 0 ? 'neg' : ''}" style="--i:${i * 6}" x="${x(i) - w / 2}" y="${t}" width="${w}" height="${h}" rx="4" fill="${color(b)}"/>` +
          (i < bars.length - 1 ? `<line class="cross" x1="${x(i) + w / 2}" x2="${x(i + 1) - w / 2}" y1="${y(b.b)}" y2="${y(b.b)}"/>` : '') +
          `<text class="ink lbl" style="--i:${i * 6}" x="${x(i)}" y="${t - 8}" text-anchor="middle">${E(short(b.v))}</text>` + LANG.t(b.label).split(' ').map((p, j) => `<text x="${x(i)}" y="${H - B + 18 + j * 15}" text-anchor="middle">${E(p)}</text>`).join(''); }).join('') + '</svg>';
      const svg = el.firstChild, bands = svg.querySelectorAll('.band'), off = () => bands.forEach(b => b.classList.remove('on'));
      slots(svg, bars.length, 0, bw, W, (i, px, py) => { off(); bands[i].classList.add('on'); tip.show(px, py, E(bars[i].label), [[color(bars[i]), bars[i].total ? 'Amount' : 'Taken off', fmt(Math.abs(bars[i].v) * (bars[i].total && bars[i].v < 0 ? -1 : 1))], ...(bars[i].note ? [['', ...bars[i].note]] : [])]); }, off);
    });
  }
  const keyRow = (r, i, total, fmt) => `<div class="k" data-i="${i}"><i style="background:${r.color}"></i><span class="n" title="${E(r.name)}">${E(r.name)}</span><b>${E(fmt(r.v))}</b><span class="p">${Math.round(r.v / total * 100)}%</span></div>`;
  /* rows: [{name, v, color}] */
  function donut(el, rows, {fmt, short, label, mid}) {
    const total = rows.reduce((a, r) => a + r.v, 0) || 1, R = 72, C = 2 * Math.PI * R; let off = 0;
    el.classList.add('anim');
    el.innerHTML = `<div class="donut"><svg class="ch-svg" viewBox="0 0 190 190" height="172" style="max-width:172px" role="img" aria-label="${E(label)}"><g transform="rotate(-90 95 95)">${rows.map((r, i) => { const len = r.v / total * C, gap = rows.length > 1 ? Math.min(2.5, len / 2) : 0, s = `<circle data-i="${i}" cx="95" cy="95" r="${R}" stroke="${r.color}" stroke-dasharray="${len - gap} ${C - len + gap}" stroke-dashoffset="${-off}"/>`; off += len; return s; }).join('')}</g>
      <text class="mid" x="95" y="96" text-anchor="middle">${E(short(total))}</text><text class="msub" x="95" y="115" text-anchor="middle">${E(mid)}</text></svg><div class="keys2">${rows.map((r, i) => keyRow(r, i, total, fmt)).join('')}</div></div>`;
    const g = el.querySelector('g'), num = el.querySelector('.mid'), sub = el.querySelector('.msub');
    if (!REDUCED.matches) g.querySelectorAll('circle').forEach((c, i) => c.animate && c.animate([{strokeDasharray: `0 ${C}`}, {strokeDasharray: c.getAttribute('stroke-dasharray')}], {duration: 750, delay: i * 70, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards'}));
    const mark = i => { g.classList.toggle('dim', i != null); el.querySelectorAll('[data-i]').forEach(n => n.classList.toggle('on', n.dataset.i === i)); const r = i != null && rows[i]; num.textContent = short(r ? r.v : total); sub.textContent = r ? Math.round(r.v / total * 100) + '%' : mid; };
    el.onpointerover = e => { const n = e.target.closest('[data-i]'); mark(n ? n.dataset.i : null); }; el.onpointerleave = () => mark(null);
  }
  /* one whole split into parts, with its legend */
  function split(el, rows, {fmt, label}) {
    const total = rows.reduce((a, r) => a + r.v, 0) || 1;
    el.classList.add('anim');
    el.innerHTML = `<div class="segbar" role="img" aria-label="${E(label)}: ${E(rows.map(r => r.name + ' ' + fmt(r.v)).join(', '))}">${rows.map((r, i) => r.v ? `<div data-i="${i}" style="flex:${r.v} 1 0;background:${r.color};color:${/c2|c4/.test(r.color) ? '#2b1604' : '#fff'}">${r.v / total > .12 ? Math.round(r.v / total * 100) + '%' : ''}</div>` : '').join('')}</div><div class="keys2">${rows.map((r, i) => keyRow(r, i, total, fmt)).join('')}</div>`;
    el.onpointermove = e => { const d = e.target.closest('.segbar [data-i]'); el.querySelectorAll('.k').forEach((k, i) => k.classList.toggle('on', !!d && +d.dataset.i === i)); if (!d) return tip.hide(); const r = rows[d.dataset.i]; tip.show(e.clientX, e.clientY, E(r.name), [[r.color, Math.round(r.v / total * 100) + '%', fmt(r.v)]]); };
    el.onpointerleave = () => { tip.hide(); el.querySelectorAll('.k').forEach(k => k.classList.remove('on')); };
  }
  /* rows: [{name, v, text, tip: [[name, value]]}] ranked bars */
  function ranked(el, rows) {
    const max = Math.max(...rows.map(r => r.v), 1e-9);
    el.classList.add('anim');
    el.innerHTML = `<div class="hb">${rows.map((r, i) => `<div class="h" data-i="${i}"><span class="n">${E(r.name)}</span><b>${E(r.text)}</b><div class="t"><i style="width:${Math.max(0, r.v / max * 100).toFixed(1)}%;--i:${i}"></i></div></div>`).join('')}</div>`;
    el.onpointermove = e => { const d = e.target.closest('.h'); if (!d || !rows[d.dataset.i].tip) return tip.hide(); tip.show(e.clientX, e.clientY, E(rows[d.dataset.i].name), rows[d.dataset.i].tip.map(t => ['', ...t])); };
    el.onpointerleave = tip.hide;
  }
  return {area, columns, waterfall, donut, split, ranked};
})();
