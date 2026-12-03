/* ================= Expire Soon page ================= */
const EX = { win: 30, prog: 'all', ad: '__all__', q: '', sk: 'days', sd: 'asc', page: 1, size: 25, built: false };
const exHay = new WeakMap();
function exHayOf(v) { let h = exHay.get(v.r); if (!h) { h = [v.name, v.tel, v.r.kid, v.adn, v.loc, v.model, v.prod, v.chassis, ...(v.parts ? v.parts.map(p => p.desc + ' ' + p.code) : [])].join(' | ').toLowerCase(); exHay.set(v.r, h); } return h; }
function exPool() {
  let l = []; if (EX.prog !== 'parts') l = l.concat(VIEW.cash); if (EX.prog !== 'cash') l = l.concat(VIEW.parts);
  return l.filter(v => isSoon(v, EX.win) && (EX.ad === '__all__' || v.adn === EX.ad));
}
function exList() { const q = EX.q.trim().toLowerCase(); return q ? exPool().filter(v => exHayOf(v).includes(q)) : exPool(); }

function renderExpiring() {
  const R = $('#page-expiring'); TODAY = todayNum();
  if (!EX.built) {
    R.innerHTML = `
    <div class="filters">
      <div class="field"><label>Ending within</label><div class="seg" data-win>${[7, 15, 30, 60, 90].map(d => `<button data-w="${d}">${d} days</button>`).join('')}</div></div>
      <div class="field"><label>Program</label><div class="seg" data-prog><button data-p="all">Both</button><button data-p="cash">Cash Coupon</button><button data-p="parts">SpareParts</button></div></div>
      <div class="field"><label>Authorized dealer</label><select data-ad></select></div>
      <div class="field search"><label>Search</label>${icon('search')}<input type="text" data-q placeholder="Name, phone, chassis, part…"></div>
      <div class="asof" data-asof></div>
    </div>
    <div class="grid g4" data-kpis></div>
    <div class="grid g-main">
      <div class="card panel"><h3>When they expire</h3><p class="desc" data-cdesc></p><div class="chart-box" style="height:250px"><canvas id="ex-chart" role="img" aria-label="Records by days left"></canvas></div></div>
      <div class="card panel"><h3>Dealers to call first</h3><p class="desc">Records ending soon per dealer. Click to filter.</p><div class="rank-list" data-rank></div></div>
    </div>
    <div class="card table-panel">
      <div class="panel-head"><div><h3>Expire Soon list</h3><p class="desc" style="margin:3px 0 0" data-count></p></div></div>
      <div class="tscroll"><table><thead data-thead></thead><tbody data-tbody></tbody></table></div>
      <div class="pager" data-pager></div>
    </div>`;
    EX.built = true;
    R.addEventListener('click', e => {
      const t = e.target.closest('button,th,.rank'); if (!t) return;
      if (t.dataset.w) { EX.win = +t.dataset.w; EX.page = 1; renderExpiring(); }
      else if (t.dataset.p) { EX.prog = t.dataset.p; EX.page = 1; renderExpiring(); }
      else if (t.dataset.pg) { EX.page = +t.dataset.pg; renderExpiring(); }
      else if (t.matches('th[data-key]')) { const k = t.dataset.key; if (EX.sk === k) EX.sd = EX.sd === 'asc' ? 'desc' : 'asc'; else { EX.sk = k; EX.sd = ['days', 'name', 'adn', 'prog', 'end'].includes(k) ? 'asc' : 'desc'; } EX.page = 1; renderExpiring(); }
      else if (t.matches('.rank')) { EX.ad = EX.ad === t.dataset.ad ? '__all__' : t.dataset.ad; EX.page = 1; renderExpiring(); }
      else if (t.dataset.edit) { const [p, id] = t.dataset.edit.split(':'); (p === 'cash' ? cashPage : partsPage).openForm(DB[p].find(r => r.id === id)); }
      else if (t.dataset.del) { const [p, id] = t.dataset.del.split(':'); (p === 'cash' ? cashPage : partsPage).delOne(id); }
    });
    R.addEventListener('change', e => { if (e.target.matches('[data-ad]')) { EX.ad = e.target.value; EX.page = 1; renderExpiring(); } else if (e.target.matches('[data-size]')) { EX.size = +e.target.value; EX.page = 1; renderExpiring(); } });
    let qt; R.addEventListener('input', e => { if (e.target.matches('[data-q]')) { clearTimeout(qt); qt = setTimeout(() => { EX.q = e.target.value; EX.page = 1; renderExpiring(); const el = $('[data-q]', R); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }, 180); } });
  }
  $$('[data-w]', R).forEach(b => b.classList.toggle('on', +b.dataset.w === EX.win));
  $$('[data-p]', R).forEach(b => b.classList.toggle('on', b.dataset.p === EX.prog));
  const ads = [...new Set([...VIEW.cash, ...VIEW.parts].map(v => v.adn))].sort();
  const sel = $('[data-ad]', R); const h = '<option value="__all__">All dealers</option>' + ads.map(a => `<option value="${esc(a)}">${esc(a)}</option>`).join('');
  if (sel.dataset.sig !== h) { sel.innerHTML = h; sel.dataset.sig = h; } if (EX.ad !== '__all__' && !ads.includes(EX.ad)) EX.ad = '__all__'; sel.value = EX.ad;
  $('[data-asof]', R).textContent = 'As of ' + fmtDate(numToISO(TODAY));

  const pool = exPool(), list = exList();
  const cc = pool.filter(v => v.prog === 'cash'), pp = pool.filter(v => v.prog === 'parts');
  const cashAt = cc.reduce((s, v) => s + v.left, 0) * UNIT, partsAt = pp.reduce((s, v) => s + v.left, 0);
  const custs = new Set(pool.map(v => v.tel || v.r.kid)).size, urgent = pool.filter(v => v.days <= 7);
  $('[data-kpis]', R).innerHTML = [
    ['t-warn', 'hourglass', `Ending within ${EX.win} days`, fmtN(pool.length), `${fmtN(custs)} customers to contact`],
    ['t-cash', 'dollar', 'Cash coupon at risk', fmtUSD(cashAt), `${fmtN(cc.length)} coupon lines`],
    ['t-parts', 'box', 'Parts units at risk', fmtN(partsAt), `${fmtN(pp.length)} machines`],
    ['t-bad', 'alert', 'Urgent, 7 days or less', fmtN(urgent.length), urgent.length ? `${fmtN(urgent.filter(v => v.days <= 1).length)} end today or tomorrow` : 'Nothing urgent']
  ].map(k => `<div class="card kpi"><div class="ico ${k[0]}">${icon(k[1])}</div><div style="min-width:0"><div class="lbl">${k[2]}</div><div class="val">${k[3]}</div><div class="sub">${k[4]}</div></div></div>`).join('');

  // chart: buckets of days
  const win = EX.win, size = win <= 15 ? 3 : win <= 30 ? 5 : win <= 60 ? 10 : 15, nb = Math.ceil((win + 1) / size);
  const labels = Array.from({ length: nb }, (_, i) => { const a = i * size, b = Math.min(win, (i + 1) * size - 1); return a === b ? `${a}` : `${a}–${b}`; });
  const bc = new Array(nb).fill(0), bp = new Array(nb).fill(0);
  pool.forEach(v => { const i = Math.min(nb - 1, Math.floor(v.days / size)); (v.prog === 'cash' ? bc : bp)[i]++; });
  $('[data-cdesc]', R).textContent = `Records with unused balance, grouped by days left until the End Date (next ${win} days).`;
  mkChart('ex-chart', { type: 'bar', data: { labels, datasets: [{ label: 'Cash Coupon', data: bc, backgroundColor: css('--cash'), borderRadius: 5, stack: 's' }, { label: 'SpareParts Privilege', data: bp, backgroundColor: css('--parts'), borderRadius: 5, stack: 's' }] },
    options: { responsive: true, maintainAspectRatio: false, animation: { duration: 400 }, plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8 } }, tooltip: { ...tooltipStyle(), callbacks: { title: i => `${i[0].label} days left` } } },
      scales: { x: { stacked: true, grid: { display: false }, title: { display: true, text: 'Days left', color: css('--ink3') } }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 }, grid: { color: css('--line2') } } } } });
  // dealers rank
  const byAd = {}; pool.forEach(v => { const o = byAd[v.adn] || (byAd[v.adn] = { c: 0, p: 0 }); v.prog === 'cash' ? o.c++ : o.p++; });
  const rk = Object.entries(byAd).sort((a, b) => (b[1].c + b[1].p) - (a[1].c + a[1].p)).slice(0, 8), rmx = Math.max(1, ...rk.map(r => r[1].c + r[1].p));
  $('[data-rank]', R).innerHTML = rk.map(([n, o]) => `<div class="rank" data-ad="${esc(n)}" style="${EX.ad === n ? 'background:var(--surface2)' : ''}"><div><div class="nm">${esc(n)}</div><div class="tr"><i class="c-cash" style="width:${o.c / rmx * 100}%"></i><i class="c-parts" style="width:${o.p / rmx * 100}%"></i></div></div><div class="n tnum">${o.c + o.p}</div></div>`).join('') + (rk.length ? '<div class="legend-row" style="margin:10px 0 0"><span><i class="c-cash"></i>Cash Coupon</span><span><i class="c-parts"></i>SpareParts</span></div>' : '<div class="empty">No records end in this window.</div>');

  // table
  const dir = EX.sd === 'asc' ? 1 : -1;
  const sv = (v, k) => k === 'name' ? v.name.toLowerCase() : k === 'prog' ? v.prog : k === 'adn' ? v.adn.toLowerCase() : k === 'risk' ? (v.prog === 'cash' ? v.left * UNIT : v.left) : v[k];
  list.sort((a, b) => { const x = sv(a, EX.sk), y = sv(b, EX.sk); return x < y ? -dir : x > y ? dir : (a.days - b.days); });
  const pages = Math.max(1, Math.ceil(list.length / EX.size)); if (EX.page > pages) EX.page = pages;
  const slice = list.slice((EX.page - 1) * EX.size, EX.page * EX.size);
  $('[data-count]', R).textContent = `${fmtN(list.length)} records ending within ${EX.win} days${list.length !== pool.length ? ` (filtered from ${fmtN(pool.length)})` : ''}`;
  const cols = [['prog', 'Program'], ['name', 'Customer'], ['adn', 'Dealer'], [null, 'Machine'], ['end', 'Ends'], ['days', 'Days left'], ['risk', 'At risk', 1], [null, 'Parts available'], [null, '']];
  $('[data-thead]', R).innerHTML = '<tr>' + cols.map((c, i) => `<th ${c[0] ? `data-key="${c[0]}"` : ''} class="${i === 0 ? 'first ' : ''}${c[2] ? 'num ' : ''}${EX.sk === c[0] ? 'sorted ' + EX.sd : ''}">${c[1]}</th>`).join('') + '</tr>';
  $('[data-tbody]', R).innerHTML = slice.length ? slice.map(v => {
    const cash = v.prog === 'cash';
    const av = cash ? [] : v.parts.filter(p => p.left > 0), pt = cash ? '<em style="color:var(--ink3)">Cash coupon</em>' : av.slice(0, 2).map(p => `${esc(p.desc || p.code)} <em>×${p.left}</em>`).join(' · ') + (av.length > 2 ? ` <em>+${av.length - 2} more</em>` : '');
    return `<tr><td class="first"><span class="prog ${v.prog}">${cash ? 'Cash Coupon' : 'SpareParts'}</span></td>
      <td class="cust"><b>${esc(v.name)}</b><span>${esc(v.tel || '—')} · ${esc(v.r.kid)}</span></td>
      <td class="cell2">${esc(v.adn)}<span>${esc(v.loc || '')}</span></td>
      <td class="cell2">${esc(v.model || v.prod || '—')}<span class="mono">${esc(v.chassis || '')}</span></td>
      <td class="mono">${fmtDate(v.end)}</td>
      <td><span class="due ${dueClass(v.days)}" style="font-size:12.5px;padding:3px 11px;margin:0">${v.days === 0 ? 'Today' : v.days === 1 ? '1 day' : v.days + ' days'}</span></td>
      <td class="num tnum"><b>${cash ? fmtUSD(v.left * UNIT) : fmtN(v.left) + ' units'}</b></td>
      <td class="parts-cell">${pt}</td>
      <td style="white-space:nowrap;text-align:right"><button class="icon-btn edit" data-edit="${v.prog}:${v.id}" title="Edit" aria-label="Edit">${icon('edit')}</button><button class="icon-btn del" data-del="${v.prog}:${v.id}" title="Delete" aria-label="Delete">${icon('trash')}</button></td></tr>`;
  }).join('') : `<tr><td colspan="${cols.length}"><div class="empty"><b>Nothing expires in this window</b>Try a longer period, or clear the dealer and search filters.</div></td></tr>`;
  $('[data-pager]', R).innerHTML = pagerHtml(EX.page, pages, list.length, EX.size);
}
PAGES.expiring = { title: 'Expire Soon', sub: 'Every coupon and privilege that still has a balance and reaches its End Date soon. Call these customers first.', eyebrow: 'Follow-up · End Date', dot: 'var(--warn)', accent: 'var(--warn)', add: null, render: renderExpiring,
  exports: () => { const l = exList(); return [
    { icon: 'clock', label: 'This list (.xlsx)', hint: `${fmtN(l.length)} records ending within ${EX.win} days, both programs`, run: () => exportExpiring(l, EX.win) },
    { icon: 'zip', label: 'One Excel per dealer (.zip)', hint: 'Summary, follow-up and all records for each dealer', run: () => exportPerDealer(['cash', 'parts'], EX.win) },
    { icon: 'download', label: 'All Cash Coupon data (.xlsx)', hint: 'Original format', run: () => exportAll('cash') },
    { icon: 'download', label: 'All SpareParts data (.xlsx)', hint: 'Original format', run: () => exportAll('parts') }]; } };

/* ================= Summary page ================= */
function heroHtml(prog, a) {
  const cash = prog === 'cash', fv = n => cash ? fmtUSD(n * UNIT) : fmtN(n), tot = a.issued || 1;
  const segs = [['Redeemed', a.used, 'c-ok'], ['Active', a.active, 'c-valid'], ['Expiring ≤ 30d', a.expiring, 'c-warn'], ['Expired unused', a.expired, 'c-bad']];
  return `<div class="card hero ${prog}">
    <div class="hero-top"><span class="tag">${icon(cash ? 'ticket' : 'wrench')}${cash ? 'Cash Coupon' : 'SpareParts Privilege'}</span>
      <div class="big">${fv(a.issued)}</div><div class="cap">${cash ? 'coupon value issued' : 'part units entitled'} · ${fmtN(a.cust)} customers · ${fmtN(a.lines)} ${cash ? 'coupon lines' : 'machines'}</div></div>
    <div class="hero-body">
      <div class="stack" title="Status split of everything issued">${segs.map(s => `<i class="${s[2]}" style="flex:${Math.max(s[1] / tot, 0.0001)} 1 0"></i>`).join('')}</div>
      <div class="legend4">${segs.map(s => `<div><div class="k"><i class="${s[2]}"></i>${s[0]}</div><div class="v">${fv(s[1])}</div><div class="p">${pct(s[1], tot)}%</div></div>`).join('')}</div>
      <div class="mini"><span>Redemption rate <b>${pct(a.used, a.issued)}%</b> · <b>${fmtN(a.nExpiring)}</b> ${cash ? 'lines' : 'machines'} ending within ${SOON} days</span><button class="link" data-go="${prog}">Open ${cash ? 'Cash Coupon' : 'SpareParts'} ${icon('chev')}</button></div>
    </div></div>`;
}
function renderSummary() {
  const R = $('#page-summary'); TODAY = todayNum();
  const ca = agg(VIEW.cash, 'cash'), pa = agg(VIEW.parts, 'parts');
  const cust = new Set([...VIEW.cash, ...VIEW.parts].map(v => v.tel || v.r.kid)).size;
  const dealers = new Set([...VIEW.cash, ...VIEW.parts].map(v => v.adn)).size;
  const soonAll = [...VIEW.cash, ...VIEW.parts].filter(v => isSoon(v, SOON));
  const next = soonAll.sort((a, b) => a.days - b.days).slice(0, 8);
  const expRec = ca.nExpired + pa.nExpired;
  const empty = !DB.cash.length && !DB.parts.length;
  R.innerHTML = (empty ? `<div class="card panel" style="margin-bottom:16px;border:1.5px dashed var(--parts)"><h3>Your database is empty</h3><p class="desc" style="margin-bottom:12px">Upload your two Excel files to fill it: the Cash Coupon file and the SpareParts Privilege file. Choose &quot;Sync&quot; and click Apply. Everyone who signs in will see the same data.</p><button class="btn sync" data-upload>${icon('upload')}Upload &amp; Sync</button></div>` : '') + `
    <div class="grid g2">${heroHtml('cash', ca)}${heroHtml('parts', pa)}</div>
    <div class="grid g4">${[
      ['t-valid', 'users', 'Customers in programs', fmtN(cust), 'unique by phone number, both programs'],
      ['t-parts', 'grid', 'Authorized dealers', fmtN(dealers), `${fmtN(DB.cash.length + DB.parts.length)} records managed`],
      ['t-warn', 'hourglass', `Expire Soon (${SOON} days)`, fmtN(ca.nExpiring + pa.nExpiring), `${fmtUSD(ca.expiring * UNIT)} cash · ${fmtN(pa.expiring)} part units`],
      ['t-bad', 'alert', 'Expired, unused', fmtN(expRec), `${fmtUSD(ca.expired * UNIT)} cash · ${fmtN(pa.expired)} part units lost`]
    ].map(k => `<div class="card kpi"><div class="ico ${k[0]}">${icon(k[1])}</div><div style="min-width:0"><div class="lbl">${k[2]}</div><div class="val">${k[3]}</div><div class="sub">${k[4]}</div></div></div>`).join('')}</div>
    <div class="grid g-main">
      <div class="card panel"><div class="panel-head"><div><h3>Upcoming End Dates</h3><p class="desc">Records with unused balance, by End Date month. Next 12 months.</p></div></div><div class="chart-box" style="height:270px"><canvas id="sm-chart" role="img" aria-label="Records ending per month"></canvas></div></div>
      <div class="card panel"><div class="panel-head"><div><h3>Next to expire</h3><p class="desc">Soonest 8 across both programs.</p></div><button class="link" data-go="expiring">See all ${icon('chev')}</button></div>
        <div class="next-list">${next.length ? next.map(v => `<div class="next" data-go="expiring"><span class="prog ${v.prog}">${v.prog === 'cash' ? 'Cash' : 'Parts'}</span><div class="who"><b>${esc(v.name)}</b><span>${esc(v.adn)}</span></div><div class="when">${fmtDate(v.end)}<br><span class="due ${dueClass(v.days)}">${v.days === 0 ? 'Today' : v.days + 'd'}</span></div></div>`).join('') : '<div class="empty"><b>All clear</b>Nothing ends in the next 30 days.</div>'}</div></div>
    </div>
    <div class="card table-panel"><div class="panel-head"><div><h3>Dealer scoreboard</h3><p class="desc" style="margin:3px 0 0">Both programs side by side. Click a dealer to see who is expiring.</p></div></div>
      <div class="tscroll" style="max-height:520px"><table class="score"><thead><tr><th class="first">Dealer</th><th class="num">Cash issued</th><th>Cash redeemed</th><th class="num">Parts units</th><th>Parts redeemed</th><th class="num">Expiring ${SOON}d</th><th class="num">Expired unused</th></tr></thead><tbody id="sb"></tbody></table></div></div>`;
  hydrateIcons(R);
  // scoreboard
  const map = {};
  const slot = n => map[n] || (map[n] = { c: [], p: [] });
  VIEW.cash.forEach(v => slot(v.adn).c.push(v)); VIEW.parts.forEach(v => slot(v.adn).p.push(v));
  const rows = Object.entries(map).map(([n, o]) => { const c = agg(o.c, 'cash'), p = agg(o.p, 'parts'); return { n, c, p, soon: c.nExpiring + p.nExpiring, exp: c.nExpired + p.nExpired }; }).sort((a, b) => (b.soon - a.soon) || (b.exp - a.exp));
  const bar = (u, t) => `<div class="minibar"><div class="bar"><i style="width:${pct(u, t)}%"></i></div><span class="tnum" style="font-size:12px;font-weight:600">${pct(u, t)}%</span></div>`;
  $('#sb', R).innerHTML = rows.map(r => `<tr data-ad="${esc(r.n)}" style="cursor:pointer"><td class="first nm">${esc(r.n)}</td><td class="num tnum">${fmtUSD(r.c.issued * UNIT)}</td><td>${r.c.issued ? bar(r.c.used, r.c.issued) : '—'}</td><td class="num tnum">${fmtN(r.p.issued)}</td><td>${r.p.issued ? bar(r.p.used, r.p.issued) : '—'}</td>
    <td class="num tnum">${r.soon ? `<span class="due ${r.soon >= 20 ? 'due-red' : 'due-amber'}" style="margin:0;font-size:12.5px">${fmtN(r.soon)}</span>` : '<span style="color:var(--ink3)">0</span>'}</td><td class="num tnum">${r.exp ? fmtN(r.exp) : '<span style="color:var(--ink3)">0</span>'}</td></tr>`).join('');
  R.onclick = e => {
    if (e.target.closest('[data-upload]')) { openUpload(); return; }
    const g = e.target.closest('[data-go]'); if (g) { location.hash = '#' + g.dataset.go; return; }
    const tr = e.target.closest('tr[data-ad]'); if (tr) { EX.ad = tr.dataset.ad; EX.prog = 'all'; EX.page = 1; location.hash = '#expiring'; }
  };
  // timeline
  const start = new Date(); const keys = [], labs = [];
  for (let i = 0; i < 12; i++) { const d = new Date(start.getFullYear(), start.getMonth() + i, 1); keys.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); labs.push(`${MONTHS[d.getMonth()]} ${String(d.getFullYear()).slice(2)}`); }
  const cc = new Array(12).fill(0), pc = new Array(12).fill(0);
  const bump = (arr, v) => { if (v.left > 0 && v.days !== null && v.days >= 0) { const i = keys.indexOf(v.end.slice(0, 7)); if (i >= 0) arr[i]++; } };
  VIEW.cash.forEach(v => bump(cc, v)); VIEW.parts.forEach(v => bump(pc, v));
  mkChart('sm-chart', { type: 'bar', data: { labels: labs, datasets: [{ label: 'Cash Coupon (lines)', data: cc, backgroundColor: css('--cash'), borderRadius: 5, stack: 's' }, { label: 'SpareParts (machines)', data: pc, backgroundColor: css('--parts'), borderRadius: 5, stack: 's' }] },
    options: { responsive: true, maintainAspectRatio: false, animation: { duration: 400 }, plugins: { legend: { position: 'bottom', labels: { usePointStyle: true, boxWidth: 8 } }, tooltip: tooltipStyle() },
      scales: { x: { stacked: true, grid: { display: false } }, y: { stacked: true, beginAtZero: true, ticks: { precision: 0 }, grid: { color: css('--line2') } } } } });
}
PAGES.summary = { title: 'Summary', sub: 'Cash Coupon and SpareParts Privilege together: what was issued, redeemed, expiring and lost.', eyebrow: 'KBC Network Support · Dealer Network', dot: 'var(--cash)', accent: 'var(--ink)', add: null, render: renderSummary,
  exports: () => [
    { icon: 'clock', label: `Expire Soon list (${SOON} days)`, hint: 'Both programs, one sheet', run: () => exportExpiring([...VIEW.cash, ...VIEW.parts].filter(v => isSoon(v, SOON)).sort((a, b) => a.days - b.days), SOON) },
    { icon: 'download', label: 'All Cash Coupon data (.xlsx)', hint: 'Original format, can be re-uploaded', run: () => exportAll('cash') },
    { icon: 'download', label: 'All SpareParts data (.xlsx)', hint: 'Original format, can be re-uploaded', run: () => exportAll('parts') },
    { icon: 'zip', label: 'One Excel per dealer (.zip)', hint: 'Both programs in each dealer file', run: () => exportPerDealer(['cash', 'parts']) }] };
