'use strict';
/* ================= helpers ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const UNIT = 15, SOON = 30;
const fmtN = n => Math.round(n).toLocaleString('en-US');
const fmtUSD = n => '$' + Math.round(n).toLocaleString('en-US');
const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
const tick = () => new Promise(r => setTimeout(r, 30));
const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

function dayNum(iso) { if (!iso) return null; const p = String(iso).split('-').map(Number); if (p.length < 3 || p.some(isNaN)) return null; return Date.UTC(p[0], p[1] - 1, p[2]) / 864e5; }
function todayNum() { const n = new Date(); return Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()) / 864e5; }
function numToISO(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }
function fmtDate(iso) { if (!iso) return '—'; const p = iso.split('-'); return `${p[2]} ${MONTHS[+p[1] - 1]} ${p[0]}`; }
function addYears(iso, y) { if (!iso) return ''; const p = iso.split('-').map(Number); const d = new Date(Date.UTC(p[0] + y, p[1] - 1, p[2])); return d.toISOString().slice(0, 10); }
let TODAY = todayNum();

const ICONS = {
  grid:'<rect x="3" y="3" width="7" height="9" rx="2"/><rect x="14" y="3" width="7" height="5" rx="2"/><rect x="14" y="12" width="7" height="9" rx="2"/><rect x="3" y="16" width="7" height="5" rx="2"/>',
  ticket:'<path d="M3 9a2 2 0 0 0 0 6v3a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1v-3a2 2 0 0 1 0-6V6a1 1 0 0 0-1-1H4a1 1 0 0 0-1 1z"/><path d="M14 5v14" stroke-dasharray="2 3"/>',
  wrench:'<path d="M14.7 6.3a4 4 0 0 0 5 5L21 12.6a1 1 0 0 1 0 1.4l-7 7a2 2 0 0 1-2.8 0l-8.2-8.2a2 2 0 0 1 0-2.8l7-7a1 1 0 0 1 1.4 0z" opacity="0"/><path d="M14.5 6.5a4.5 4.5 0 0 1 5.9-4.2l-2.8 2.8 1.4 1.4 2.8-2.8a4.5 4.5 0 0 1-5.8 6L7.5 20.4a2 2 0 0 1-2.9-2.8z"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  upload:'<path d="M12 16V4m0 0L7 9m5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  download:'<path d="M12 4v12m0 0 5-5m-5 5-5-5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
  plus:'<path d="M12 5v14M5 12h14"/>', edit:'<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V4h6v3"/>',
  search:'<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', x:'<path d="M6 6l12 12M18 6 6 18"/>',
  chev:'<path d="m9 6 6 6-6 6"/>', chevdown:'<path d="m6 9 6 6 6-6"/>', moon:'<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M2 12h2m16 0h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  refresh:'<path d="M20 11a8 8 0 0 0-14.5-3.5L4 9m0-5v5h5M4 13a8 8 0 0 0 14.5 3.5L20 15m0 5v-5h-5"/>',
  dollar:'<path d="M12 3v18m4-14.5C15 5.5 13.6 5 12 5c-2.2 0-4 1-4 3s1.8 2.6 4 3 4 1 4 3-1.8 3-4 3c-1.7 0-3.2-.6-4.2-1.6"/>',
  check:'<path d="m5 12.5 4.5 4.5L19 7.5"/>', alert:'<path d="M12 3 2 20h20z"/><path d="M12 10v4m0 3v.1"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6.5 6.5 0 0 1 3.5 6"/>',
  box:'<path d="m3 7.5 9-4.5 9 4.5v9L12 21l-9-4.5z"/><path d="m3 7.5 9 4.5 9-4.5M12 12v9"/>',
  file:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>',
  zip:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M10 10h2m-2 3h2m-2 3h2"/>',
  hourglass:'<path d="M6 3h12M6 21h12M7 3v3.5a5 5 0 0 0 2 4l1.5 1.5L9 13.5a5 5 0 0 0-2 4V21m10 0v-3.5a5 5 0 0 0-2-4L13.5 12 15 10.5a5 5 0 0 0 2-4V3"/>',
  filter:'<path d="M3 5h18l-7 8v6l-4-2v-4z"/>'
};
const icon = n => `<svg class="i" viewBox="0 0 24 24">${ICONS[n] || ''}</svg>`;
function hydrateIcons(root = document) { $$('[data-i]', root).forEach(el => { if (!el.dataset.done) { el.innerHTML = icon(el.dataset.i); el.style.display = 'inline-flex'; el.dataset.done = 1; } }); }

let uidN = 0;
const uid = p => p + (++uidN).toString(36) + Math.random().toString(36).slice(2, 5);
const adName = r => r.ad || '(Unassigned)';
const cap = s => s;

/* ================= data model =================
   cash : flat records (one per coupon line, same columns as the Excel export)
   parts: one record per machine (Kubota ID + chassis) with nested part lines */
const CASH_HEAD = ['Country','Kubota ID','First Name','Last Name','Commune/Sub-District','Village','District','Province','Telephone','Product Type','SKC Model','Chassis No.','Engine Code','Order','Bill. Doc.','SOrg.','Sales Organization','Billing Date','End Date','Total cash coupon','Coupon usage','Total Cash Coupon-Left Balance','Latest order date'];
const CASH_KEYS = ['country','kid','first','last','commune','village','district','prov','tel','prod','model','chassis','engine','order','billdoc','sorg','ad','bill','end','total','usage','left','latest'];
const PARTS_HEAD = ['Country','Kubota ID','First Name','Last Name','Village','Commune/Sub-District','District','City','Telephone','Product Type','SKC Model','Chassis No.','Engine Code','Order','Bill. Doc.','SOrg.','Sales Organization','Billing Date','End Date','Privilege Material Code','Privilege Material Code','Quantity','E-Coupon usage','Total E-Coupon Left Bal','Latest order date'];
const PARTS_KEYS = ['country','kid','first','last','village','commune','district','city','tel','prod','model','chassis','engine','order','billdoc','sorg','ad','bill','end'];

const DB = { cash: [], parts: [] };
let META = { cash: null, parts: null };       // last sync info
let VIEW = { cash: [], parts: [] };           // derived rows
const OK_STATUS = { used: 'Redeemed', expired: 'Expired unused', expiring: 'Expiring soon', active: 'Active' };
const RANK = { expired: 0, expiring: 1, active: 2, used: 3 };

function cashFromArr(a) { const o = { id: uid('c') }; CASH_KEYS.forEach((k, i) => o[k] = a[i] ?? (k === 'total' || k === 'usage' || k === 'left' ? 0 : '')); o.bill = o.bill || ''; o.end = o.end || ''; o.latest = o.latest || ''; return o; }
function partsFromArr(a) {
  const o = { id: uid('m') };
  PARTS_KEYS.forEach((k, i) => o[k] = a[i] ?? ''); o.bill = o.bill || ''; o.end = o.end || '';
  o.parts = (a[19] || []).map(p => ({ code: p[0], desc: p[1], qty: p[2], used: p[3], left: p[4], latest: p[5] || '' }));
  return o;
}
function statusOf(left, days) {
  if (left <= 0) return 'used';
  if (days === null) return 'active';
  if (days < 0) return 'expired';
  if (days <= SOON) return 'expiring';
  return 'active';
}
function viewCash(r) {
  const days = r.end ? dayNum(r.end) - TODAY : null;
  return { prog: 'cash', r, id: r.id, name: `${r.first || ''} ${r.last || ''}`.replace(/^-\s*/, '').trim() || '—', tel: r.tel, adn: adName(r), loc: r.prov, prod: r.prod, model: r.model, chassis: r.chassis, bill: r.bill, end: r.end, days,
    total: +r.total || 0, usage: +r.usage || 0, left: +r.left || 0, st: statusOf(+r.left || 0, days) };
}
function viewParts(r) {
  const days = r.end ? dayNum(r.end) - TODAY : null;
  let total = 0, usage = 0, left = 0;
  for (const p of r.parts) { total += +p.qty || 0; usage += +p.used || 0; left += +p.left || 0; }
  return { prog: 'parts', r, id: r.id, name: `${r.first || ''} ${r.last || ''}`.trim() || '—', tel: r.tel, adn: adName(r), loc: r.city, prod: r.prod, model: r.model, chassis: r.chassis, bill: r.bill, end: r.end, days,
    total, usage, left, st: statusOf(left, days), parts: r.parts };
}
function rebuildView(which) {
  TODAY = todayNum();
  if (!which || which === 'cash') VIEW.cash = DB.cash.map(viewCash);
  if (!which || which === 'parts') VIEW.parts = DB.parts.map(viewParts);
}
const valOf = (v, n) => v.prog === 'cash' ? n * UNIT : n;
const fmtVal = (v, n) => v.prog === 'cash' ? fmtUSD(n * UNIT) : fmtN(n);

/* aggregate a list of view rows of ONE program (units) */
function agg(list, prog) {
  const a = { issued: 0, used: 0, active: 0, expiring: 0, expired: 0, lines: list.length, nExpired: 0, nExpiring: 0, nUsed: 0, nActive: 0 };
  const cust = new Set(), redeemedCust = new Set();
  for (const v of list) {
    a.issued += v.total; a.used += v.usage;
    if (v.st === 'expired') { a.expired += v.left; a.nExpired++; }
    else if (v.st === 'expiring') { a.expiring += v.left; a.nExpiring++; }
    else if (v.st === 'active') { a.active += v.left; a.nActive++; }
    else a.nUsed++;
    const ck = v.tel || v.r.kid; cust.add(ck); if (v.usage > 0) redeemedCust.add(ck);
  }
  a.valid = a.active + a.expiring; a.cust = cust.size; a.redeemedCust = redeemedCust.size;
  return a;
}
const isSoon = (v, win) => v.left > 0 && v.days !== null && v.days >= 0 && v.days <= win;
function dueClass(d) { if (d === null) return 'due-none'; if (d < 0) return 'due-red'; if (d <= 7) return 'due-red'; if (d <= 15) return 'due-amber'; return 'due-soft'; }
function dueText(d) { if (d === null) return 'No end date'; if (d < 0) return `${-d}d ago`; if (d === 0) return 'Today'; if (d === 1) return 'Tomorrow'; return `in ${d} days`; }

