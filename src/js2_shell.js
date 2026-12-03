/* ================= toast / modal ================= */
function toast(msg, o = {}) {
  const t = document.createElement('div'); t.className = 'toast ' + (o.kind || 'ok');
  t.innerHTML = `<span>${esc(msg)}</span>${o.undo ? '<button type="button">Undo</button>' : ''}`;
  if (o.undo) t.querySelector('button').onclick = () => { undo(); t.remove(); };
  $('#toasts').appendChild(t);
  setTimeout(() => t.remove(), o.undo ? 9000 : 4500);
}
let modalClose = null;
function openModal({ title, body, foot = '', size = '', lock = false, mount }) {
  closeModal();
  const root = $('#modalRoot');
  root.innerHTML = `<div class="scrim"><div class="modal ${size}" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="m-head"><h3>${esc(title)}</h3><button class="icon-btn" data-close aria-label="Close">${icon('x')}</button></div><div class="m-body">${body}</div>${foot ? `<div class="m-foot">${foot}</div>` : ''}</div></div>`;
  const scrim = $('.scrim', root);
  const close = () => { root.innerHTML = ''; modalClose = null; document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  document.addEventListener('keydown', onKey);
  $$('[data-close]', root).forEach(b => b.addEventListener('click', close));
  if (!lock) scrim.addEventListener('mousedown', e => { if (e.target === scrim) close(); });
  modalClose = close;
  if (mount) mount(root, close);
  return close;
}
function closeModal() { if (modalClose) modalClose(); }
function confirmBox({ title, text, ok = 'Delete', danger = true }) {
  return new Promise(res => {
    openModal({ title, size: 'sm', body: `<p style="margin:0;color:var(--ink2)">${text}</p>`,
      foot: `<button class="btn" data-close>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" id="cfOk">${esc(ok)}</button>`,
      mount: (root, close) => { $('#cfOk', root).onclick = () => { close(); res(true); }; $$('[data-close]', root).forEach(b => b.addEventListener('click', () => res(false))); $('.scrim', root).addEventListener('mousedown', e => { if (e.target.classList.contains('scrim')) res(false); }); } });
  });
}

/* ================= commit / undo ================= */
let UNDO = null;
function commit(ds, next, msg, meta) {
  UNDO = { ds, prev: DB[ds], prevMeta: META[ds] };
  DB[ds] = next; if (meta !== undefined) META[ds] = meta;
  rebuildView(ds); persist(ds); refreshAll(); toast(msg, { undo: true });
}
function undo() {
  if (!UNDO) return; const { ds, prev, prevMeta } = UNDO; UNDO = null;
  DB[ds] = prev; META[ds] = prevMeta; rebuildView(ds); persist(ds); refreshAll(); toast('Change undone');
}

/* ================= charts ================= */
const css = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const CH = {};
function chartBase() {
  Chart.defaults.font.family = "'Inter','Noto Sans Khmer',sans-serif"; Chart.defaults.font.size = 12;
  Chart.defaults.color = css('--ink2'); Chart.defaults.borderColor = css('--line2');
}
function mkChart(id, cfg) { const el = document.getElementById(id); if (CH[id]) { CH[id].destroy(); delete CH[id]; } if (!el) return; chartBase(); CH[id] = new Chart(el, cfg); }
const STC = () => ({ used: css('--ok'), active: css('--valid'), expiring: css('--warn'), expired: css('--bad') });
const tooltipStyle = () => ({ backgroundColor: '#111A33', titleColor: '#fff', bodyColor: '#E6EBF8', padding: 10, cornerRadius: 8, boxPadding: 4 });

function pagerHtml(page, pages, total, size) {
  const nums = []; const add = n => { if (!nums.includes(n) && n >= 1 && n <= pages) nums.push(n); };
  add(1); add(page - 1); add(page); add(page + 1); add(pages);
  nums.sort((a, b) => a - b);
  let h = ''; let last = 0;
  for (const n of nums) { if (n - last > 1) h += '<button disabled>…</button>'; h += `<button data-pg="${n}" class="${n === page ? 'on' : ''}">${n}</button>`; last = n; }
  const from = total ? (page - 1) * size + 1 : 0, to = Math.min(total, page * size);
  return `<span class="tnum">${fmtN(from)}–${fmtN(to)} of ${fmtN(total)}</span>
    <label style="display:flex;gap:6px;align-items:center">Rows <select data-size>${[25, 50, 100].map(s => `<option ${s === size ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
    <div class="pn"><button data-pg="${page - 1}" ${page <= 1 ? 'disabled' : ''}>‹</button>${h}<button data-pg="${page + 1}" ${page >= pages ? 'disabled' : ''}>›</button></div>`;
}

/* ================= Excel export ================= */
function saveBlob(blob, name) {
  const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}
const EPOCH = dayNum('1899-12-30');
function sheetFrom(head, rows, dateCols = [], widths) {
  const ws = XLSX.utils.aoa_to_sheet([head, ...rows]);
  for (let r = 1; r <= rows.length; r++) for (const c of dateCols) {
    const cell = ws[XLSX.utils.encode_cell({ r, c })];
    if (cell && typeof cell.v === 'string' && /^\d{4}-\d\d-\d\d$/.test(cell.v)) { cell.t = 'n'; cell.v = dayNum(cell.v) - EPOCH; cell.z = 'yyyy-mm-dd'; delete cell.w; }
  }
  ws['!cols'] = (widths || head.map(h => Math.max(10, String(h).length + 2))).map(w => ({ wch: w }));
  if (rows.length) ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: rows.length, c: head.length - 1 } }) };
  return ws;
}
const nz = v => (v === '' || v === undefined ? null : v);
function flatCash(recs) { return recs.map(r => CASH_KEYS.map(k => nz(r[k]))); }
function flatParts(recs) {
  const out = [];
  for (const r of recs) {
    const head = PARTS_KEYS.map(k => nz(r[k]));
    if (!r.parts.length) { out.push([...head, null, null, null, null, null, null]); continue; }
    for (const p of r.parts) out.push([...head, nz(p.code), nz(p.desc), p.qty, p.used, p.left, nz(p.latest)]);
  }
  return out;
}
const partsPreview = (v, sep = '; ') => { const a = v.parts.filter(p => p.left > 0); return a.length ? a.map(p => `${p.desc || p.code} ×${p.left}`).join(sep) : 'Fully redeemed'; };
const CASH_REP = ['Kubota ID', 'Customer', 'Telephone', 'Dealer', 'Province', 'Product', 'Model', 'Chassis', 'Billing Date', 'End Date', 'Days Left', 'Issued ($)', 'Used ($)', 'Left ($)', 'Status'];
const PARTS_REP = ['Kubota ID', 'Customer', 'Telephone', 'Dealer', 'City', 'Product', 'Model', 'Chassis', 'Billing Date', 'End Date', 'Days Left', 'Qty', 'Used', 'Left', 'Status', 'Parts still available'];
function repRows(prog, list) {
  return list.map(v => prog === 'cash'
    ? [v.r.kid, v.name, v.tel, v.adn, v.loc, v.prod, v.model, v.chassis, v.bill || null, v.end || null, v.days, v.total * UNIT, v.usage * UNIT, v.left * UNIT, OK_STATUS[v.st]]
    : [v.r.kid, v.name, v.tel, v.adn, v.loc, v.prod, v.model, v.chassis, v.bill || null, v.end || null, v.days, v.total, v.usage, v.left, OK_STATUS[v.st], partsPreview(v)]);
}
const CASH_W = [13, 26, 14, 18, 18, 18, 12, 20, 12, 12, 9, 10, 9, 9, 15], PARTS_W = [13, 26, 14, 18, 16, 16, 12, 20, 12, 12, 9, 7, 7, 7, 15, 90];
const sortRep = list => [...list].sort((a, b) => (RANK[a.st] - RANK[b.st]) || ((a.days ?? 1e9) - (b.days ?? 1e9)));

function addReportSheets(wb, prog, list) {
  const rep = prog === 'cash' ? CASH_REP : PARTS_REP, w = prog === 'cash' ? CASH_W : PARTS_W;
  const sorted = sortRep(list);
  XLSX.utils.book_append_sheet(wb, sheetFrom(rep, repRows(prog, sorted.filter(v => v.st === 'expired' || v.st === 'expiring')), [8, 9], w), 'Needs follow-up');
  XLSX.utils.book_append_sheet(wb, sheetFrom(rep, repRows(prog, sorted), [8, 9], w), 'All records');
}
function summaryRows(prog, list) {
  const a = agg(list, prog), uc = prog === 'cash' ? UNIT : 1, u = prog === 'cash' ? '($)' : '(units)';
  return [['Metric', 'Value'], ['Customers (by phone no.)', a.cust], ['Customers redeemed', a.redeemedCust],
    ['Records expiring within 30 days', a.nExpiring], ['Records expired unused', a.nExpired], ['Records', a.lines],
    ['Issued ' + u, a.issued * uc], ['Redeemed ' + u, a.used * uc], ['Redemption rate', a.issued ? pct(a.used, a.issued) + '%' : '-'],
    ['Expiring within 30 days ' + u, a.expiring * uc], ['Expired, unused ' + u, a.expired * uc], ['Valid, still redeemable ' + u, a.valid * uc]];
}
function addSummarySheet(wb, title, ad, prog, list) {
  const rows = [[title, ad], ['As of', numToISO(TODAY)], [], ...summaryRows(prog, list)];
  const ws = XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = [{ wch: 44 }, { wch: 22 }];
  XLSX.utils.book_append_sheet(wb, ws, 'Summary');
}
function buildReportWB(prog, list, title, ad) {
  const wb = XLSX.utils.book_new(); addSummarySheet(wb, title, ad || 'All dealers', prog, list); addReportSheets(wb, prog, list); return wb;
}
const PROG_NAME = { cash: 'Cash Coupon', parts: 'SpareParts Privilege' };
const safeName = s => (String(s).replace(/[^A-Za-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'file');
const stamp = () => numToISO(TODAY);

async function runExport(label, fn) {
  toast(`Preparing ${label}…`); await tick();
  try { await fn(); toast(`${label} downloaded`); } catch (e) { console.error(e); toast('Export failed: ' + e.message, { kind: 'bad' }); }
}
const exportAll = prog => runExport(`${PROG_NAME[prog]} (all data)`, async () => {
  const wb = XLSX.utils.book_new();
  const ws = prog === 'cash' ? sheetFrom(CASH_HEAD, flatCash(DB.cash), [17, 18, 22]) : sheetFrom(PARTS_HEAD, flatParts(DB.parts), [17, 18, 24]);
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
  XLSX.writeFile(wb, `${prog === 'cash' ? 'Cash_Coupon' : 'SpareParts_Privilege'}_ALL_${stamp()}.xlsx`);
});
const exportView = (prog, list, tag) => runExport(`${PROG_NAME[prog]} (${tag})`, async () => {
  XLSX.writeFile(buildReportWB(prog, list, `KBC ${PROG_NAME[prog]} report (${tag})`, ''), `${safeName(PROG_NAME[prog])}_${safeName(tag)}_${stamp()}.xlsx`);
});
function expiringSheet(list) {
  const head = ['Program', 'Kubota ID', 'Customer', 'Telephone', 'Dealer', 'Province / City', 'Product', 'Model', 'Chassis', 'Billing Date', 'End Date', 'Days Left', 'Cash left ($)', 'Parts units left', 'Detail'];
  const rows = list.map(v => [PROG_NAME[v.prog], v.r.kid, v.name, v.tel, v.adn, v.loc, v.prod, v.model, v.chassis, v.bill || null, v.end || null, v.days,
    v.prog === 'cash' ? v.left * UNIT : null, v.prog === 'parts' ? v.left : null, v.prog === 'cash' ? `${v.left} coupon unit(s) × $${UNIT}` : partsPreview(v)]);
  return sheetFrom(head, rows, [9, 10], [20, 13, 26, 14, 18, 18, 18, 12, 20, 12, 12, 9, 12, 12, 80]);
}
const exportExpiring = (list, win) => runExport(`Expire Soon list (${win} days)`, async () => {
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, expiringSheet(list), `Expiring ${win} days`);
  XLSX.writeFile(wb, `Expire_Soon_${win}days_${stamp()}.xlsx`);
});
const exportPerDealer = (progs, win = SOON) => runExport('one Excel file per dealer (.zip)', async () => {
  const zip = new JSZip(); const names = new Set(); progs.forEach(p => VIEW[p].forEach(v => names.add(v.adn)));
  const ads = [...names].sort(); let i = 0;
  for (const ad of ads) {
    const wb = XLSX.utils.book_new(); let any = false;
    for (const p of progs) {
      const list = VIEW[p].filter(v => v.adn === ad); if (!list.length) continue; any = true;
      const t = PROG_NAME[p];
      const ws = XLSX.utils.aoa_to_sheet([[`KBC ${t} report`, ad], ['As of', stamp()], [], ...summaryRows(p, list)]); ws['!cols'] = [{ wch: 44 }, { wch: 22 }];
      XLSX.utils.book_append_sheet(wb, ws, `${p === 'cash' ? 'Cash' : 'Parts'} Summary`);
      const rep = p === 'cash' ? CASH_REP : PARTS_REP, w = p === 'cash' ? CASH_W : PARTS_W, sorted = sortRep(list);
      XLSX.utils.book_append_sheet(wb, sheetFrom(rep, repRows(p, sorted.filter(v => isSoon(v, win) || v.st === 'expired')), [8, 9], w), `${p === 'cash' ? 'Cash' : 'Parts'} Follow-up`);
      XLSX.utils.book_append_sheet(wb, sheetFrom(rep, repRows(p, sorted), [8, 9], w), `${p === 'cash' ? 'Cash' : 'Parts'} All`);
    }
    if (!any) continue;
    zip.file(`${safeName(ad)}_Report.xlsx`, XLSX.write(wb, { bookType: 'xlsx', type: 'array' }));
    if (++i % 5 === 0) await tick();
  }
  saveBlob(await zip.generateAsync({ type: 'blob' }), `KBC_Dealer_Reports_${stamp()}.zip`);
});

/* ================= router ================= */
const PAGES = {};
let CUR = 'summary';
function route() {
  let p = (location.hash || '#summary').slice(1); if (!PAGES[p]) p = 'summary';
  CUR = p; const pg = PAGES[p];
  $$('.page').forEach(s => s.hidden = s.id !== 'page-' + p);
  $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.page === p));
  $('#pgTitle').textContent = pg.title; $('#pgSub').textContent = pg.sub; $('#eyeTxt').textContent = pg.eyebrow;
  $('#eyeDot').style.background = pg.dot;
  document.documentElement.style.setProperty('--accent', pg.accent);
  $('#addBtn').hidden = !pg.add; if (pg.add) $('#addTxt').textContent = pg.add;
  closeExportMenu(); window.scrollTo(0, 0); pg.render();
}
function refreshAll() {
  const soon = VIEW.cash.filter(v => isSoon(v, SOON)).length + VIEW.parts.filter(v => isSoon(v, SOON)).length;
  $('#navCount').textContent = fmtN(soon); $('#navCount').style.display = soon ? '' : 'none';
  $('#sfCash').textContent = fmtN(DB.cash.length); $('#sfParts').textContent = fmtN(DB.parts.length);
  const m = [META.cash, META.parts].filter(Boolean).sort((a, b) => b.at - a.at)[0];
  $('#sfSync').textContent = m ? new Date(m.at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' }) + ' · ' + m.label : 'Original data';
  fillLists(); PAGES[CUR].render();
}
function fillLists() {
  const uniq = (arr, f) => [...new Set(arr.map(f).filter(Boolean))].sort();
  const set = (id, vals) => { $(id).innerHTML = vals.map(v => `<option value="${esc(v)}">`).join(''); };
  set('#dl-ads', uniq([...DB.cash, ...DB.parts], r => r.ad)); set('#dl-prov', uniq(DB.cash, r => r.prov)); set('#dl-city', uniq(DB.parts, r => r.city));
  set('#dl-prod', uniq([...DB.cash, ...DB.parts], r => r.prod)); set('#dl-model', uniq([...DB.cash, ...DB.parts], r => r.model));
}
/* export dropdown */
let menuItems = [];
function closeExportMenu() { $('#exportMenu').hidden = true; }
function openExportMenu() {
  menuItems = PAGES[CUR].exports();
  $('#exportMenu').innerHTML = menuItems.map((m, i) => `<button data-mi="${i}">${icon(m.icon)}<span><b>${esc(m.label)}</b><small>${esc(m.hint)}</small></span></button>`).join('');
  $('#exportMenu').hidden = false;
}
