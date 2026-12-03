/* ================= Upload & Sync ================= */
const sv = v => v === null || v === undefined ? '' : String(v).replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
const nv = v => { const n = Number(v); return isFinite(n) ? Math.round(n) : 0; };
const p2 = n => String(n).padStart(2, '0');
function dateIso(v) {
  if (v === null || v === undefined || v === '') return '';
  if (typeof v === 'number') { const d = XLSX.SSF.parse_date_code(v); return d ? `${d.y}-${p2(d.m)}-${p2(d.d)}` : ''; }
  if (v instanceof Date) return isNaN(v) ? '' : `${v.getFullYear()}-${p2(v.getMonth() + 1)}-${p2(v.getDate())}`;
  const s = String(v).trim(); let m;
  if ((m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return `${m[1]}-${p2(m[2])}-${p2(m[3])}`;
  if ((m = s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/))) return `${m[3]}-${p2(m[2])}-${p2(m[1])}`;
  const d = new Date(s); return isNaN(d) ? '' : `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}
const lc = v => sv(v).toLowerCase();

async function parseUpload(file, setMsg) {
  setMsg('Reading Excel file…'); await tick();
  const buf = await file.arrayBuffer();
  setMsg('Opening workbook (large files can take a few seconds)…'); await tick();
  const wb = XLSX.read(buf, { type: 'array', dense: true });
  setMsg('Finding the data sheet…'); await tick();
  let rows = null, hi = -1;
  const order = [...wb.SheetNames].sort((a, b) => (lc(b) === 'sheet1') - (lc(a) === 'sheet1'));
  for (const n of order) {
    const r = XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, defval: null, raw: true });
    const i = r.findIndex((row, ix) => ix < 30 && row && row.some(c => lc(c) === 'kubota id'));
    if (i >= 0) { rows = r; hi = i; break; }
  }
  if (!rows) throw new Error('No sheet with a "Kubota ID" column was found.');
  const head = rows[hi].map(lc);
  const type = head.includes('privilege material code') || head.includes('e-coupon usage') ? 'parts' : head.includes('total cash coupon') ? 'cash' : null;
  if (!type) throw new Error('This file does not look like a Cash Coupon or SpareParts Privilege export.');
  const find = (name, nth = 0) => { let seen = 0; for (let i = 0; i < head.length; i++) if (head[i] === name) { if (seen === nth) return i; seen++; } return -1; };
  setMsg('Reading rows…'); await tick();
  const body = rows.slice(hi + 1);
  let skipped = 0, out;
  if (type === 'cash') {
    const col = {}; CASH_HEAD.forEach((h, i) => col[CASH_KEYS[i]] = find(h.toLowerCase()));
    out = [];
    for (const r of body) {
      if (!r) continue; const kid = sv(r[col.kid]); if (!kid) { if (r.some(c => c !== null && c !== '')) skipped++; continue; }
      const o = {}; CASH_KEYS.forEach(k => { const c = col[k]; const x = c >= 0 ? r[c] : null; o[k] = ['bill', 'end', 'latest'].includes(k) ? dateIso(x) : ['total', 'usage', 'left'].includes(k) ? nv(x) : sv(x); });
      if (col.left < 0) o.left = o.total - o.usage;
      out.push(o);
    }
  } else {
    const col = {}; PARTS_HEAD.slice(0, 19).forEach((h, i) => col[PARTS_KEYS[i]] = find(h.toLowerCase()));
    const cCode = find('privilege material code', 0), cDesc = find('privilege material code', 1), cQ = find('quantity'), cU = find('e-coupon usage'), cL = find('total e-coupon left bal'), cLat = find('latest order date');
    const m = new Map(); out = [];
    for (const r of body) {
      if (!r) continue; const kid = sv(r[col.kid]); if (!kid) { if (r.some(c => c !== null && c !== '')) skipped++; continue; }
      const ch = col.chassis >= 0 ? sv(r[col.chassis]) : ''; const key = kid + '|' + ch;
      let o = m.get(key);
      if (!o) { o = {}; PARTS_KEYS.forEach(k => { const c = col[k]; const x = c >= 0 ? r[c] : null; o[k] = ['bill', 'end'].includes(k) ? dateIso(x) : sv(x); }); o.parts = []; m.set(key, o); out.push(o); }
      const q = cQ >= 0 ? nv(r[cQ]) : 0, u = cU >= 0 ? nv(r[cU]) : 0;
      o.parts.push({ code: cCode >= 0 ? sv(r[cCode]) : '', desc: cDesc >= 0 ? sv(r[cDesc]) : '', qty: q, used: u, left: cL >= 0 ? nv(r[cL]) : q - u, latest: cLat >= 0 ? dateIso(r[cLat]) : '' });
    }
  }
  return { type, records: out, sheetRows: body.length, skipped };
}

/* keys and signatures for matching */
const keyBase = (type, r) => type === 'cash' ? [r.kid, r.chassis, r.billdoc, r.order].join('|') : r.kid + '|' + r.chassis;
function keyed(type, list) { const seen = {}; const m = new Map(); for (const r of list) { const b = keyBase(type, r); seen[b] = (seen[b] || 0) + 1; m.set(b + '#' + seen[b], r); } return m; }
function sigOf(type, r) {
  if (type === 'cash') return CASH_KEYS.map(k => r[k] ?? '').join('\u0001');
  const lines = r.parts.map(p => [p.code, p.desc, p.qty, p.used, p.left, p.latest || ''].join('\u0002')).sort().join('\u0003');
  return PARTS_KEYS.map(k => r[k] ?? '').join('\u0001') + '\u0004' + lines;
}
function analyze(type, incoming) {
  const ex = keyed(type, DB[type]), inn = keyed(type, incoming);
  const res = { type, ex, inn, added: [], updated: [], same: 0, missing: [] };
  for (const [k, r] of inn) { const o = ex.get(k); if (!o) res.added.push(k); else if (sigOf(type, o) !== sigOf(type, r)) res.updated.push(k); else res.same++; }
  for (const k of ex.keys()) if (!inn.has(k)) res.missing.push(k);
  return res;
}
function applySync(type, mode, A, meta) {
  const mk = () => uid(type === 'cash' ? 'c' : 'm');
  let next;
  if (mode === 'replace') next = [...A.inn.values()].map(r => ({ ...r, id: mk() }));
  else {
    next = []; const upd = new Set(A.updated);
    for (const [k, o] of A.ex) {
      if (A.inn.has(k)) next.push(upd.has(k) ? { ...A.inn.get(k), id: o.id, ck: o.ck } : o);
      else if (mode === 'merge') next.push(o);
    }
    const add = A.added.map(k => ({ ...A.inn.get(k), id: mk() }));
    next = [...add, ...next];
  }
  return next;
}

const sample = (type, A, keys) => keys.slice(0, 4).map(k => { const r = (A.inn.get(k) || A.ex.get(k)); return `${esc(r.kid)}${r.chassis ? ' · ' + esc(r.chassis) : ''}`; }).join('<br>');

let UPRUN = null;
function openUpload(file) {
  const dz = `<div class="dz" id="dz" tabindex="0" role="button">${icon('upload')}<b>Drop your Excel file here, or click to choose</b><span>Cash Coupon or SpareParts Privilege export (.xlsx). The type is detected from the columns.</span></div>
    <p class="note" style="margin-top:14px"><b>How sync works.</b> Rows are matched by Kubota ID + chassis (+ bill doc and order for coupons). You choose whether to only add and update, to also remove rows that are no longer in the file, or to replace everything. You can undo right after.</p>`;
  const close = openModal({ title: 'Upload & Sync', size: 'lg', body: dz, mount: m => hookDz(m) });
  UPRUN = run;
  if (file) run(file);
  function hookDz(m) { const d = $('#dz', m); if (!d) return; d.onclick = () => $('#fileInput').click(); d.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') $('#fileInput').click(); }; }
  async function run(f) {
    const m = $('#modalRoot'); const body = $('.m-body', m); $('.m-foot', m)?.remove();
    body.innerHTML = `<div style="text-align:center;padding:30px 0"><div class="spin"></div><b id="upMsg">Reading ${esc(f.name)}…</b></div>`;
    try {
      const res = await parseUpload(f, t => { const e = $('#upMsg'); if (e) e.textContent = t; });
      await tick(); const A = analyze(res.type, res.records);
      review(f, res, A);
    } catch (e) {
      console.error(e);
      body.innerHTML = `<div class="note bad"><b>Could not use this file.</b><br>${esc(e.message)}</div><p class="note" style="margin-top:12px">Expected columns, for example: <span class="mono">Kubota ID, First Name, Last Name, Telephone, Sales Organization, Billing Date, End Date</span> plus <span class="mono">Total cash coupon, Coupon usage</span> for Cash Coupon, or <span class="mono">Privilege Material Code, Quantity, E-Coupon usage</span> for SpareParts.</p>` ;
      $('.m-body', m).insertAdjacentHTML('beforeend', `<div style="margin-top:14px"><button class="btn" id="again">Choose another file</button></div>`);
      $('#again', m).onclick = () => $('#fileInput').click();
    }
  }
  function review(f, res, A) {
    const type = res.type, m = $('#modalRoot'), name = PROG_NAME[type], unit = type === 'cash' ? 'coupon lines' : 'machines';
    const body = $('.m-body', m);
    body.innerHTML = `<div class="note"><b>${name}</b> detected in <b>${esc(f.name)}</b>: ${fmtN(res.sheetRows)} rows → ${fmtN(res.records.length)} ${unit}${res.skipped ? ` (${fmtN(res.skipped)} rows without Kubota ID skipped)` : ''}. Currently in the app: ${fmtN(DB[type].length)} ${unit}.</div>
      <div class="diff"><div class="n"><b>${fmtN(A.added.length)}</b><small>New</small></div><div class="u"><b>${fmtN(A.updated.length)}</b><small>Updated</small></div><div><b>${fmtN(A.same)}</b><small>Unchanged</small></div><div class="m"><b>${fmtN(A.missing.length)}</b><small>Not in file</small></div></div>
      ${(A.added.length || A.updated.length) ? `<div class="samples" style="display:grid;grid-template-columns:1fr 1fr;gap:14px">${A.added.length ? `<div><b style="font-family:var(--font)">New e.g.</b><br>${sample(type, A, A.added)}</div>` : '<div></div>'}${A.updated.length ? `<div><b style="font-family:var(--font)">Updated e.g.</b><br>${sample(type, A, A.updated)}</div>` : '<div></div>'}</div>` : ''}
      <div class="flabel" style="margin-top:18px">What should happen?</div>
      <div class="modes">
        <label class="mode"><input type="radio" name="mode" value="merge" checked><div><b>Sync: add new and update changed</b><span>Keeps the ${fmtN(A.missing.length)} records that are not in this file. Safest choice.</span></div></label>
        <label class="mode warn"><input type="radio" name="mode" value="mirror"><div><b>Mirror: also remove records not in the file</b><span>${fmtN(A.missing.length)} records will be deleted so the app matches the file exactly.</span></div></label>
        <label class="mode warn"><input type="radio" name="mode" value="replace"><div><b>Replace everything with this file</b><span>Discards all current data and edits for ${name}.</span></div></label>
      </div>`;
    const foot = document.createElement('div'); foot.className = 'm-foot';
    foot.innerHTML = `<button class="btn" id="chg">Choose another file</button><button class="btn" data-close>Cancel</button><button class="btn sync" id="apply">${icon('refresh')}Apply sync</button>`;
    $('.modal', m).appendChild(foot);
    $('#chg', m).onclick = () => $('#fileInput').click(); $$('[data-close]', foot).forEach(b => b.onclick = closeModal);
    $('#apply', m).onclick = () => {
      const mode = $('input[name="mode"]:checked', m).value;
      const rm = mode === 'mirror' ? A.missing.length : mode === 'replace' ? DB[type].length : 0;
      const meta = { at: Date.now(), label: f.name.replace(/\.[^.]+$/, '').slice(0, 16), file: f.name, mode };
      const next = applySync(type, mode, A);
      closeModal();
      commit(type, next, mode === 'replace' ? `Replaced ${name} with ${fmtN(next.length)} ${unit}` : `Synced ${name}: ${fmtN(A.added.length)} new, ${fmtN(A.updated.length)} updated${rm ? `, ${fmtN(rm)} removed` : ''}`, meta);
      if (location.hash !== '#' + type) location.hash = '#' + type;
    };
  }
}
