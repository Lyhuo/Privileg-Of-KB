/* ================= Cash Coupon + SpareParts pages ================= */
function makeProgram(key) {
  const isCash = key === 'cash';
  const S = { ad: '__all__', st: '__all__', loc: '__all__', q: '', sk: isCash ? 'left' : 'left', sd: 'desc', page: 1, size: 25, sel: new Set(), open: new Set(), built: false };
  const root = () => $('#page-' + key);
  const accent = isCash ? 'var(--cash)' : 'var(--parts)';
  const lbl = isCash ? { loc: 'Province', locAll: 'All provinces', unit: '$', issued: 'Coupon value issued', ph: 'Name, phone, Kubota ID, province…' }
                     : { loc: 'City', locAll: 'All cities', unit: '', issued: 'Parts entitlement issued', ph: 'Name, phone, chassis, part…' };

  function shell() {
    root().innerHTML = `
    <div class="filters">
      <div class="field"><label>Authorized dealer</label><select data-f="ad"></select></div>
      <div class="field"><label>${lbl.loc}</label><select data-f="loc"></select></div>
      <div class="field"><label>Status</label><select data-f="st">
        <option value="__all__">All statuses</option><option value="expiring">Expiring within 30 days</option><option value="expired">Expired, unused</option><option value="active">Active, valid</option><option value="used">Fully redeemed</option></select></div>
      <div class="field search"><label>Search</label>${icon('search')}<input type="text" data-f="q" placeholder="${lbl.ph}"></div>
      <div class="asof" data-asof></div>
    </div>
    <div class="grid g4" data-kpis></div>
    <div class="grid g-main">
      <div class="card panel"><h3>${isCash ? 'Leakage by dealer' : 'Leakage by dealer'}</h3>
        <p class="desc">Redeemed, active, expiring and expired-unused ${isCash ? 'value' : 'part units'} per dealer, ranked by leakage. Click a dealer to filter the table.</p>
        <div class="legend-row"><span><i class="c-ok"></i>Redeemed</span><span><i class="c-valid"></i>Active</span><span><i class="c-warn"></i>Expiring ≤ 30 days</span><span><i class="c-bad"></i>Expired unused</span></div>
        <div class="lb" data-lb></div></div>
      <div class="card panel"><h3>Program breakdown</h3><p class="desc" data-ddesc></p>
        <div class="donut-wrap"><canvas id="${key}-donut" role="img" aria-label="Status split"></canvas><div class="donut-center" data-dc></div></div>
        <div class="stat-list" data-ds></div></div>
    </div>
    <div class="card table-panel">
      <div class="panel-head"><div><h3>${isCash ? 'Customer coupon detail' : 'Machine privilege detail'}</h3><p class="desc" style="margin:3px 0 0" data-count></p></div></div>
      <div class="bulk" data-bulk hidden><span data-bn></span><button class="btn sm danger" data-bulkdel>${icon('trash')}Delete selected</button><button class="btn sm ghost" data-bulkclr>Clear selection</button></div>
      <div class="tscroll"><table><thead data-thead></thead><tbody data-tbody></tbody></table></div>
      <div class="pager" data-pager></div>
    </div>`;
    wire(); S.built = true;
  }

  const cols = isCash
    ? [['name', 'Customer'], ['adn', 'Dealer'], ['loc', 'Province'], ['prod', 'Product'], ['bill', 'Billed'], ['end', 'Expires'], ['total', 'Issued', 1], ['usage', 'Used', 1], ['left', 'Left', 1], ['st', 'Status'], [null, '']]
    : [['name', 'Customer'], ['adn', 'Dealer'], ['loc', 'City'], ['prod', 'Machine'], ['end', 'Expires'], [null, 'Parts still available'], ['total', 'Qty', 1], ['usage', 'Used', 1], ['left', 'Left', 1], ['st', 'Status'], [null, '']];

  function scoped() { return VIEW[key].filter(v => (S.ad === '__all__' || v.adn === S.ad) && (S.loc === '__all__' || v.loc === S.loc)); }
  function filtered(sc) {
    const q = S.q.trim().toLowerCase();
    return sc.filter(v => (S.st === '__all__' || v.st === S.st) && (!q || hay(v).includes(q)));
  }
  const hayCache = new WeakMap();
  function hay(v) {
    let h = hayCache.get(v.r);
    if (!h) { h = [v.name, v.tel, v.r.kid, v.adn, v.loc, v.model, v.prod, v.chassis, v.r.engine, ...(v.parts ? v.parts.map(p => p.desc + ' ' + p.code) : [])].join(' | ').toLowerCase(); hayCache.set(v.r, h); }
    return h;
  }
  function sortVal(v, k) {
    if (k === 'st') return RANK[v.st];
    if (k === 'name') return v.name.toLowerCase();
    const x = v[k]; if (x === null || x === undefined) return typeof v[k] === 'number' ? 1e9 : ''; return typeof x === 'string' ? x.toLowerCase() : x;
  }

  function render() {
    if (!S.built) shell();
    const R = root(); TODAY = todayNum();
    // selects
    const ads = [...new Set(VIEW[key].map(v => v.adn))].sort(), locs = [...new Set(VIEW[key].map(v => v.loc).filter(Boolean))].sort();
    if (S.ad !== '__all__' && !ads.includes(S.ad)) S.ad = '__all__'; if (S.loc !== '__all__' && !locs.includes(S.loc)) S.loc = '__all__';
    const fill = (f, first, vals, cur) => { const el = $(`[data-f="${f}"]`, R); const h = `<option value="__all__">${first}</option>` + vals.map(a => `<option value="${esc(a)}">${esc(a)}</option>`).join(''); if (el.dataset.sig !== h) { el.innerHTML = h; el.dataset.sig = h; } el.value = cur; };
    fill('ad', 'All dealers', ads, S.ad); fill('loc', lbl.locAll, locs, S.loc); $('[data-f="st"]', R).value = S.st;
    $('[data-asof]', R).textContent = 'As of ' + fmtDate(numToISO(TODAY));

    const sc = scoped(), a = agg(sc, key), f = filtered(sc), uc = isCash ? UNIT : 1, fv = n => isCash ? fmtUSD(n * UNIT) : fmtN(n);
    // KPIs
    $('[data-kpis]', R).innerHTML = [
      ['t-' + key, isCash ? 'dollar' : 'box', lbl.issued, fv(a.issued), `${fmtN(a.cust)} customers · ${fmtN(a.lines)} ${isCash ? 'coupon lines' : 'machines'}`],
      ['t-ok', 'check', 'Redeemed', fv(a.used), `${fmtN(a.redeemedCust)} customers · ${pct(a.used, a.issued)}% of issued`],
      ['t-warn', 'hourglass', 'Valid, still redeemable', fv(a.valid), `${fv(a.expiring)} expiring within ${SOON} days (${fmtN(a.nExpiring)} ${isCash ? 'lines' : 'machines'})`],
      ['t-bad', 'alert', 'Expired, unused (leakage)', fv(a.expired), `${fmtN(a.nExpired)} ${isCash ? 'coupon lines' : 'machines'} lapsed unclaimed`]
    ].map(k => `<div class="card kpi"><div class="ico ${k[0]}">${icon(k[1])}</div><div style="min-width:0"><div class="lbl">${k[2]}</div><div class="val">${k[3]}</div><div class="sub">${k[4]}</div></div></div>`).join('');

    // leaderboard
    const by = {};
    for (const v of VIEW[key].filter(v => S.loc === '__all__' || v.loc === S.loc)) {
      const o = by[v.adn] || (by[v.adn] = { used: 0, active: 0, expiring: 0, expired: 0, total: 0 });
      o.used += v.usage; o.total += v.total; if (v.st === 'expired') o.expired += v.left; else if (v.st === 'expiring') o.expiring += v.left; else if (v.st === 'active') o.active += v.left;
    }
    const rows = Object.entries(by).sort((x, y) => (y[1].expired - x[1].expired) || (y[1].total - x[1].total));
    const mx = Math.max(1, ...rows.map(r => r[1].total));
    $('[data-lb]', R).innerHTML = rows.map(([n, o]) => `<div class="lb-row ${S.ad === n ? 'on' : ''}" data-ad="${esc(n)}" title="${esc(n)} · redeemed ${fv(o.used)} · expiring ${fv(o.expiring)} · expired ${fv(o.expired)}">
      <div class="lb-name">${esc(n)}</div><div class="lb-track"><i class="c-ok" style="width:${o.used / mx * 100}%"></i><i class="c-valid" style="width:${o.active / mx * 100}%"></i><i class="c-warn" style="width:${o.expiring / mx * 100}%"></i><i class="c-bad" style="width:${o.expired / mx * 100}%"></i></div>
      <div class="lb-total">${fv(o.total)}</div></div>`).join('') || '<div class="empty">No data</div>';

    // donut
    const col = STC(), tot = a.used + a.active + a.expiring + a.expired || 1;
    const segs = [['Redeemed', a.used, col.used], ['Active', a.active, col.active], ['Expiring ≤ 30 days', a.expiring, col.expiring], ['Expired unused', a.expired, col.expired]];
    $('[data-ddesc]', R).textContent = S.ad === '__all__' ? 'Overall split across the selected scope.' : `Split for ${S.ad}.`;
    $('[data-dc]', R).innerHTML = `<b class="tnum">${pct(a.used, a.issued)}%</b><small>redeemed</small>`;
    $('[data-ds]', R).innerHTML = segs.map(s => `<div><span><i style="background:${s[2]}"></i>${s[0]}</span><b class="tnum">${fv(s[1])} <span style="color:var(--ink3);font-weight:500">(${pct(s[1], tot)}%)</span></b></div>`).join('');
    mkChart(key + '-donut', { type: 'doughnut', data: { labels: segs.map(s => s[0]), datasets: [{ data: segs.map(s => s[1]), backgroundColor: segs.map(s => s[2]), borderColor: css('--surface'), borderWidth: 3, hoverOffset: 4 }] },
      options: { responsive: true, maintainAspectRatio: false, cutout: '70%', animation: { duration: 500 }, plugins: { legend: { display: false }, tooltip: { ...tooltipStyle(), callbacks: { label: c => ` ${c.label}: ${fv(c.parsed)}` } } } } });

    // table
    const dir = S.sd === 'asc' ? 1 : -1;
    f.sort((x, y) => { const p = sortVal(x, S.sk), q = sortVal(y, S.sk); return p < q ? -dir : p > q ? dir : 0; });
    const pages = Math.max(1, Math.ceil(f.length / S.size)); if (S.page > pages) S.page = pages;
    const slice = f.slice((S.page - 1) * S.size, S.page * S.size);
    $('[data-count]', R).textContent = `${fmtN(f.length)} ${isCash ? 'coupon lines' : 'machines'}${f.length !== sc.length ? ` (filtered from ${fmtN(sc.length)})` : ''}`;
    const allSel = slice.length && slice.every(v => S.sel.has(v.id));
    $('[data-thead]', R).innerHTML = `<tr><th class="first">${isCash ? '' : '<span style="display:inline-block;width:30px"></span>'}<input type="checkbox" data-all ${allSel ? 'checked' : ''} aria-label="Select page"></th>` +
      cols.map(c => `<th ${c[0] ? `data-key="${c[0]}"` : ''} class="${c[2] ? 'num ' : ''}${S.sk === c[0] ? 'sorted ' + S.sd : ''}">${c[1]}</th>`).join('') + '</tr>';
    $('[data-tbody]', R).innerHTML = slice.length ? slice.map(rowHtml).join('') : `<tr><td colspan="${cols.length + 1}"><div class="empty"><b>No matching records</b>Try clearing a filter or searching for something else.</div></td></tr>`;
    $('[data-pager]', R).innerHTML = pagerHtml(S.page, pages, f.length, S.size);
    const n = S.sel.size; $('[data-bulk]', R).hidden = !n; $('[data-bn]', R).textContent = `${fmtN(n)} selected`;
  }

  function dueCell(v) {
    if (!v.end) return '—';
    return `<span class="mono">${fmtDate(v.end)}</span>` + (v.left > 0 ? `<br><span class="due ${dueClass(v.days)}">${dueText(v.days)}</span>` : '');
  }
  function rowHtml(v) {
    const chk = `<input type="checkbox" data-chk="${v.id}" ${S.sel.has(v.id) ? 'checked' : ''} aria-label="Select row">`;
    const act = `<td style="white-space:nowrap;text-align:right"><button class="icon-btn edit" data-edit="${v.id}" title="Edit" aria-label="Edit">${icon('edit')}</button><button class="icon-btn del" data-del="${v.id}" title="Delete" aria-label="Delete">${icon('trash')}</button></td>`;
    const cust = `<td class="cust"><b>${esc(v.name)}</b><span>${esc(v.tel || '—')} · ${esc(v.r.kid)}</span></td>`;
    const badge = `<td><span class="badge b-${v.st}">${OK_STATUS[v.st]}</span></td>`;
    if (isCash) {
      return `<tr class="${S.sel.has(v.id) ? 'sel' : ''}"><td class="first">${chk}</td>${cust}<td>${esc(v.adn)}</td><td>${esc(v.loc || '—')}</td>
        <td class="cell2">${esc(v.prod || '—')}<span>${esc(v.model || '')}</span></td><td class="mono">${fmtDate(v.bill)}</td><td>${dueCell(v)}</td>
        <td class="num tnum">${fmtUSD(v.total * UNIT)}</td><td class="num tnum">${fmtUSD(v.usage * UNIT)}</td><td class="num tnum"><b>${fmtUSD(v.left * UNIT)}</b></td>${badge}${act}</tr>`;
    }
    const av = v.parts.filter(p => p.left > 0), shown = av.slice(0, 2).map(p => `${esc(p.desc || p.code)} <em>×${p.left}</em>`).join(' · ');
    const txt = av.length ? shown + (av.length > 2 ? ` <em>+${av.length - 2} more</em>` : '') : '<em>Fully redeemed</em>';
    const open = S.open.has(v.id);
    let h = `<tr class="${S.sel.has(v.id) ? 'sel' : ''}"><td class="first"><div style="display:flex;gap:4px;align-items:center"><button class="chev ${open ? 'open' : ''}" data-open="${v.id}" aria-label="Show part lines">${icon('chev')}</button>${chk}</div></td>${cust}<td>${esc(v.adn)}</td><td>${esc(v.loc || '—')}</td>
      <td class="cell2">${esc(v.model || v.prod || '—')}<span class="mono">${esc(v.chassis)}</span></td><td>${dueCell(v)}</td><td class="parts-cell">${txt}</td>
      <td class="num tnum">${fmtN(v.total)}</td><td class="num tnum">${fmtN(v.usage)}</td><td class="num tnum"><b>${fmtN(v.left)}</b></td>${badge}${act}</tr>`;
    if (open) h += `<tr class="sub"><td colspan="${cols.length + 1}"><table class="sub-table"><thead><tr><th>Part code</th><th>Description</th><th class="num">Qty</th><th class="num">Used</th><th class="num">Left</th><th>Latest order</th></tr></thead><tbody>${v.parts.map(p => `<tr><td class="mono">${esc(p.code)}</td><td>${esc(p.desc)}</td><td class="num tnum">${p.qty}</td><td class="num tnum">${p.used}</td><td class="num tnum"><b>${p.left}</b></td><td class="mono">${fmtDate(p.latest)}</td></tr>`).join('')}</tbody></table></td></tr>`;
    return h;
  }

  function wire() {
    const R = root();
    R.addEventListener('change', e => {
      const t = e.target;
      if (t.dataset.f) { S[t.dataset.f] = t.value; S.page = 1; render(); }
      else if (t.matches('[data-size]')) { S.size = +t.value; S.page = 1; render(); }
      else if (t.matches('[data-chk]')) { t.checked ? S.sel.add(t.dataset.chk) : S.sel.delete(t.dataset.chk); render(); }
      else if (t.matches('[data-all]')) { $$('[data-chk]', R).forEach(c => t.checked ? S.sel.add(c.dataset.chk) : S.sel.delete(c.dataset.chk)); render(); }
    });
    let qt; R.addEventListener('input', e => { if (e.target.dataset.f === 'q') { clearTimeout(qt); qt = setTimeout(() => { S.q = e.target.value; S.page = 1; render(); const el = $('[data-f="q"]', R); el.focus(); el.setSelectionRange(el.value.length, el.value.length); }, 180); } });
    R.addEventListener('click', e => {
      const t = e.target.closest('button,th,.lb-row'); if (!t) return;
      if (t.dataset.pg) { S.page = +t.dataset.pg; render(); R.querySelector('.table-panel').scrollIntoView({ block: 'start', behavior: 'smooth' }); }
      else if (t.matches('th[data-key]')) { const k = t.dataset.key; if (S.sk === k) S.sd = S.sd === 'asc' ? 'desc' : 'asc'; else { S.sk = k; S.sd = ['name', 'adn', 'loc', 'prod', 'end', 'bill', 'st'].includes(k) ? 'asc' : 'desc'; } S.page = 1; render(); }
      else if (t.matches('.lb-row')) { S.ad = S.ad === t.dataset.ad ? '__all__' : t.dataset.ad; S.page = 1; render(); }
      else if (t.dataset.open) { S.open.has(t.dataset.open) ? S.open.delete(t.dataset.open) : S.open.add(t.dataset.open); render(); }
      else if (t.dataset.edit) openForm(DB[key].find(r => r.id === t.dataset.edit));
      else if (t.dataset.del) delOne(t.dataset.del);
      else if ('bulkdel' in t.dataset) delMany();
      else if ('bulkclr' in t.dataset) { S.sel.clear(); render(); }
    });
  }

  async function delOne(id) {
    const v = VIEW[key].find(x => x.id === id); if (!v) return;
    if (!await confirmBox({ title: isCash ? 'Delete coupon line?' : 'Delete machine?', text: `<b>${esc(v.name)}</b> (${esc(v.r.kid)}${v.chassis ? ' · ' + esc(v.chassis) : ''}) will be removed${isCash ? '' : ' together with its ' + v.parts.length + ' part line(s)'}. You can undo right after.` })) return;
    S.sel.delete(id); commit(key, DB[key].filter(r => r.id !== id), 'Record deleted');
  }
  async function delMany() {
    const ids = new Set(S.sel); if (!ids.size) return;
    if (!await confirmBox({ title: `Delete ${fmtN(ids.size)} records?`, text: `The ${fmtN(ids.size)} selected ${isCash ? 'coupon lines' : 'machines'} will be removed. You can undo right after.`, ok: `Delete ${fmtN(ids.size)}` })) return;
    S.sel.clear(); commit(key, DB[key].filter(r => !ids.has(r.id)), `${fmtN(ids.size)} records deleted`);
  }

  /* ---------- add / edit form ---------- */
  const F = (k, l, o = {}) => ({ k, l, ...o });
  const groups = isCash
    ? [['Customer', [F('kid', 'Kubota ID', { req: 1 }), F('tel', 'Telephone'), F('first', 'First name'), F('last', 'Last name')]],
       ['Location', [F('prov', 'Province', { list: 'prov' }), F('district', 'District'), F('commune', 'Commune / Sub-district'), F('village', 'Village')]],
       ['Dealer & machine', [F('ad', 'Authorized dealer (Sales Organization)', { req: 1, list: 'ads', full: 1 }), F('prod', 'Product type', { list: 'prod' }), F('model', 'SKC model', { list: 'model' }), F('chassis', 'Chassis no.'), F('engine', 'Engine code'), F('sorg', 'SOrg.'), F('country', 'Country')]],
       ['Billing', [F('order', 'Order'), F('billdoc', 'Bill. doc.'), F('bill', 'Billing date', { type: 'date' }), F('end', 'End date (coupon expires)', { type: 'date', req: 1 }), F('latest', 'Latest order date', { type: 'date' })]],
       ['Cash coupon (units of $15)', [F('total', 'Total cash coupon', { type: 'number' }), F('usage', 'Coupon usage', { type: 'number' })]]]
    : [['Customer', [F('kid', 'Kubota ID', { req: 1 }), F('tel', 'Telephone'), F('first', 'First name'), F('last', 'Last name')]],
       ['Location', [F('city', 'City', { list: 'city' }), F('district', 'District'), F('commune', 'Commune / Sub-district'), F('village', 'Village')]],
       ['Dealer & machine', [F('ad', 'Authorized dealer (Sales Organization)', { req: 1, list: 'ads', full: 1 }), F('prod', 'Product type', { list: 'prod' }), F('model', 'SKC model', { list: 'model' }), F('chassis', 'Chassis no.', { req: 1 }), F('engine', 'Engine code'), F('sorg', 'SOrg.'), F('country', 'Country')]],
       ['Billing', [F('order', 'Order'), F('billdoc', 'Bill. doc.'), F('bill', 'Billing date', { type: 'date' }), F('end', 'End date (privilege expires)', { type: 'date', req: 1 })]]];

  function fieldHtml(f, val) {
    const id = `f_${f.k}`, v = esc(val ?? '');
    let inp;
    if (f.type === 'date') inp = `<input type="date" id="${id}" value="${v}">`;
    else if (f.type === 'number') inp = `<input type="number" id="${id}" value="${v}" min="0" step="1" inputmode="numeric">`;
    else inp = `<input type="text" id="${id}" value="${v}" ${f.list ? `list="dl-${f.list}"` : ''} autocomplete="off">`;
    return `<div class="${f.full ? 'full' : ''}"><label class="flabel" for="${id}">${f.l}${f.req ? ' <span class="req">*</span>' : ''}</label>${inp}<div class="err" data-err="${f.k}" hidden></div></div>`;
  }
  const lineRow = (p = {}) => `<tr><td><input data-lc type="text" value="${esc(p.code || '')}" placeholder="Part code"></td><td><input data-ld type="text" value="${esc(p.desc || '')}" placeholder="Description"></td><td style="width:84px"><input data-lq type="number" min="0" value="${p.qty ?? 1}"></td><td style="width:84px"><input data-lu type="number" min="0" value="${p.used ?? 0}"></td><td class="l" data-ll>${(p.qty ?? 1) - (p.used ?? 0)}</td><td style="width:44px"><button type="button" class="icon-btn del" data-lrm title="Remove line" aria-label="Remove line">${icon('trash')}</button></td><td hidden data-lt>${esc(p.latest || '')}</td></tr>`;

  function openForm(rec) {
    const isNew = !rec;
    const base = rec || (isCash ? { country: 'KH', sorg: '', bill: numToISO(TODAY), end: addYears(numToISO(TODAY), 1), total: 2, usage: 0, left: 2 } : { country: 'KH', bill: numToISO(TODAY), end: addYears(numToISO(TODAY), 2), parts: [] });
    const body = `<form id="rf" novalidate><div class="fgrid">${groups.map(g => `<div class="fgroup">${g[0]}</div>` + g[1].map(f => fieldHtml(f, base[f.k])).join('')).join('')}
      ${isCash ? `<div><label class="flabel">Left balance (auto)</label><div class="calc" id="f_left">${(+base.total || 0) - (+base.usage || 0)}</div></div>` : ''}
      ${isCash ? '' : `<div class="fgroup">Recommended parts (20% privilege)</div><div class="full" style="overflow:auto"><table class="lines"><thead><tr><th>Part code</th><th>Description</th><th>Qty</th><th>Used</th><th style="text-align:center">Left</th><th></th></tr></thead><tbody id="lines">${(base.parts.length ? base.parts : [{}]).map(lineRow).join('')}</tbody></table><button type="button" class="btn sm" id="addLine" style="margin-top:8px">${icon('plus')}Add part line</button><div class="err" data-err="lines" hidden></div></div>`}
    </div></form>`;
    openModal({ title: isNew ? (isCash ? 'Add coupon record' : 'Add machine privilege') : (isCash ? 'Edit coupon record' : 'Edit machine privilege'), size: isCash ? '' : 'lg', lock: true, body,
      foot: `<button class="btn" data-close type="button">Cancel</button><button class="btn primary" id="saveBtn" type="button" style="--accent:${accent}">${isNew ? 'Add record' : 'Save changes'}</button>`,
      mount: (m, close) => {
        const g = id => $('#' + id, m);
        let endTouched = !isNew;
        g('f_end').addEventListener('input', () => endTouched = true);
        g('f_bill').addEventListener('change', () => { if (!endTouched && g('f_bill').value) g('f_end').value = addYears(g('f_bill').value, isCash ? 1 : 2); });
        if (isCash) { const upd = () => g('f_left').textContent = (+g('f_total').value || 0) - (+g('f_usage').value || 0); g('f_total').addEventListener('input', upd); g('f_usage').addEventListener('input', upd); }
        else {
          const tb = g('lines');
          tb.addEventListener('input', e => { const tr = e.target.closest('tr'); if (tr) $('[data-ll]', tr).textContent = (+$('[data-lq]', tr).value || 0) - (+$('[data-lu]', tr).value || 0); });
          tb.addEventListener('click', e => { const b = e.target.closest('[data-lrm]'); if (b) b.closest('tr').remove(); });
          g('addLine').onclick = () => { tb.insertAdjacentHTML('beforeend', lineRow()); const ins = $$('[data-lc]', tb); ins[ins.length - 1].focus(); };
        }
        g('saveBtn').onclick = () => {
          $$('.err', m).forEach(e => e.hidden = true);
          const out = {}; let bad = false;
          const fail = (k, msg) => { const e = $(`[data-err="${k}"]`, m); if (e) { e.textContent = msg; e.hidden = false; } bad = true; };
          groups.forEach(gr => gr[1].forEach(f => { let v = g('f_' + f.k).value.trim(); if (f.type === 'number') v = Math.max(0, Math.round(+v || 0)); out[f.k] = v; if (f.req && !v) fail(f.k, 'Required'); }));
          if (!bad && out.end && dayNum(out.end) === null) fail('end', 'Enter a valid date');
          if (isCash) { if (out.usage > out.total) fail('usage', 'Usage cannot be more than the total'); out.left = (out.total || 0) - (out.usage || 0); }
          else {
            out.parts = $$('#lines tr', m).map(tr => ({ code: $('[data-lc]', tr).value.trim(), desc: $('[data-ld]', tr).value.trim(), qty: Math.max(0, Math.round(+$('[data-lq]', tr).value || 0)), used: Math.max(0, Math.round(+$('[data-lu]', tr).value || 0)), latest: $('[data-lt]', tr).textContent.trim() })).filter(p => p.code || p.desc);
            if (!out.parts.length) fail('lines', 'Add at least one part line');
            if (out.parts.some(p => p.used > p.qty)) fail('lines', 'Used cannot be more than Qty on a line');
            out.parts.forEach(p => p.left = p.qty - p.used);
            if (!bad && DB.parts.some(r => r.kid === out.kid && r.chassis === out.chassis && (!rec || r.id !== rec.id))) fail('chassis', 'This customer + chassis already exists. Edit that machine instead.');
          }
          if (bad) { const first = $('.err:not([hidden])', m); if (first) first.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }
          const next = { ...(rec || { id: uid(isCash ? 'c' : 'm'), latest: '' }), ...out };
          close();
          if (isNew) { commit(key, [next, ...DB[key]], 'Record added'); S.page = 1; }
          else commit(key, DB[key].map(r => r.id === rec.id ? next : r), 'Record updated');
        };
        g('f_kid').focus();
      } });
  }

  return {
    render, openForm, delOne, S,
    exports: () => {
      const sc = scoped(), f = filtered(sc), n = VIEW[key].filter(v => isSoon(v, SOON));
      return [
        { icon: 'file', label: 'Current view (.xlsx)', hint: `${fmtN(f.length)} records with the filters applied`, run: () => exportView(key, f, 'current view') },
        { icon: 'clock', label: `Expire Soon only (.xlsx)`, hint: `${fmtN(n.length)} records ending within ${SOON} days`, run: () => exportView(key, n, `expiring ${SOON} days`) },
        { icon: 'download', label: 'All data, original format (.xlsx)', hint: `${fmtN(DB[key].length)} ${isCash ? 'lines' : 'machines'} · same columns as your KADS export, can be re-uploaded`, run: () => exportAll(key) },
        { icon: 'zip', label: 'One Excel per dealer (.zip)', hint: 'Summary + follow-up + all records for each dealer', run: () => exportPerDealer([key]) }
      ];
    }
  };
}
const cashPage = makeProgram('cash'), partsPage = makeProgram('parts');
PAGES.cash = { title: 'Cash Coupon', sub: '$30 cash coupon for existing customers, issued as two $15 units per coupon.', eyebrow: 'Program 1 · Cash Coupon', dot: 'var(--cash)', accent: 'var(--cash)', add: 'Add coupon record', render: cashPage.render, exports: cashPage.exports, add_: () => cashPage.openForm(null) };
PAGES.parts = { title: 'SpareParts Privilege', sub: '20% discount on recommended spare parts for all customers, valid 2 years from purchase.', eyebrow: 'Program 2 · SpareParts Privilege', dot: 'var(--parts)', accent: 'var(--parts)', add: 'Add machine', render: partsPage.render, exports: partsPage.exports, add_: () => partsPage.openForm(null) };
