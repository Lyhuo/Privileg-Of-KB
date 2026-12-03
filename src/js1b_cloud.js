/* ================= Firebase: login + Firestore =================
   Data layout (kept small on purpose so the free plan is enough):
     cash_chunks/{c0001..}  and  parts_chunks/{p0001..}
        { json: "<array of records as JSON text>", n: <count>, upd, by }
     meta/app  { cash: {last sync info}, parts: {last sync info} }
   About 50 documents hold everything, so opening the site costs ~50 reads. */
const LIMIT = 450 * 1024, MAXDOC = 900 * 1024;
const enc = new TextEncoder(); const bytes = s => enc.encode(s).length;
const stripCk = r => { const { ck, ...rest } = r; return rest; };

const Cloud = {
  auth: null, db: null, user: null, ready: false, unsubs: [],
  recs: { cash: new Map(), parts: new Map() },      // chunk id -> records
  saved: { cash: new Map(), parts: new Map() },     // chunk id -> JSON text last seen in Firestore
  timers: {}, busy: {}, again: {},
  configured() { const c = window.FIREBASE_CONFIG; return !!(c && c.apiKey && c.projectId && !/PASTE|YOUR/i.test(c.apiKey + c.projectId)); },
  init() { firebase.initializeApp(window.FIREBASE_CONFIG); this.auth = firebase.auth(); this.db = firebase.firestore(); },
  setState(t, bad) { const e = $('#cloudState'); if (e) { e.textContent = t; e.style.color = bad ? '#FF9A93' : ''; } },
  friendly(e) {
    const c = (e && e.code) || '';
    if (c.includes('permission-denied')) return 'This account is not allowed to use the database. Ask the admin to add your email to the Firestore rules.';
    if (c.includes('unavailable') || c.includes('network')) return 'Cannot reach Firebase. Check your internet connection.';
    if (c.includes('resource-exhausted')) return 'Firebase free quota is used up for today. Try again tomorrow or upgrade the plan.';
    return (e && e.message) || 'Unknown error';
  },
  fail(e) { console.error(e); this.setState('Not saved', true); toast('Firebase: ' + this.friendly(e), { kind: 'bad' }); },

  async start() {
    this.stop();
    const first = ds => new Promise((res, rej) => {
      let done = false;
      const u = this.db.collection(ds + '_chunks').onSnapshot(snap => { this.onSnap(ds, snap, !done); if (!done) { done = true; res(); } },
        err => { if (!done) { done = true; rej(err); } else this.fail(err); });
      this.unsubs.push(u);
    });
    this.unsubs.push(this.db.doc('meta/app').onSnapshot(s => { const d = s.exists ? s.data() : {}; META = { cash: d.cash || null, parts: d.parts || null }; if (this.ready) refreshAll(); }, () => {}));
    await Promise.all([first('cash'), first('parts')]);
    this.ready = true; this.setState('Saved ✓');
  },
  stop() {
    this.unsubs.forEach(u => { try { u(); } catch (e) {} }); this.unsubs = []; this.ready = false;
    for (const ds of ['cash', 'parts']) { this.recs[ds].clear(); this.saved[ds].clear(); DB[ds] = []; }
    META = { cash: null, parts: null }; UNDO = null; rebuildView();
  },
  flat(ds) { const out = []; for (const id of [...this.recs[ds].keys()].sort()) for (const r of this.recs[ds].get(id)) out.push(r); return out; },
  onSnap(ds, snap, initial) {
    let changed = false;
    snap.docChanges().forEach(ch => {
      const id = ch.doc.id;
      if (ch.type === 'removed') { if (this.recs[ds].delete(id)) { this.saved[ds].delete(id); changed = true; } return; }
      const json = ch.doc.data().json || '[]';
      if (this.saved[ds].get(id) === json && this.recs[ds].has(id)) return;   // our own write coming back
      const arr = JSON.parse(json); arr.forEach(r => r.ck = id);
      this.recs[ds].set(id, arr); this.saved[ds].set(id, json); changed = true;
    });
    if (changed || initial) { DB[ds] = this.flat(ds); rebuildView(ds); if (!initial) { refreshAll(); toast('Data updated by another user'); } }
  },

  flush(ds) {
    if (this.busy[ds]) { this.again[ds] = true; return; }
    this.busy[ds] = true;
    this.write(ds).then(() => this.writeMeta()).then(() => this.setState('Saved ✓'))
      .catch(e => this.fail(e)).finally(() => { this.busy[ds] = false; if (this.again[ds]) { this.again[ds] = false; this.flush(ds); } });
  },
  async writeMeta() { await this.db.doc('meta/app').set({ cash: META.cash || null, parts: META.parts || null }, { merge: true }); },
  async write(ds) {
    const prefix = ds === 'cash' ? 'c' : 'p', groups = new Map(), loose = [];
    for (const r of DB[ds]) { if (r.ck) { if (!groups.has(r.ck)) groups.set(r.ck, []); groups.get(r.ck).push(r); } else loose.push(r); }
    const jsonOf = a => JSON.stringify(a.map(stripCk));
    const sizes = new Map(); for (const [id, a] of groups) sizes.set(id, bytes(jsonOf(a)));
    let next = 1 + Math.max(0, ...[...groups.keys(), ...this.saved[ds].keys()].map(k => parseInt(k.slice(1), 10) || 0));
    const newId = () => prefix + String(next++).padStart(4, '0');
    for (const r of loose) {
      const sz = bytes(JSON.stringify(stripCk(r))) + 1; let best = null;
      for (const [id, s] of sizes) if (s + sz < LIMIT && (best === null || s < sizes.get(best))) best = id;
      if (best === null) { best = newId(); groups.set(best, []); sizes.set(best, 2); }
      groups.get(best).push(r); r.ck = best; sizes.set(best, sizes.get(best) + sz);
    }
    const ops = [];
    for (const [id, a] of [...groups]) {
      let arr = a, json = jsonOf(arr);
      while (bytes(json) > MAXDOC && arr.length > 1) {                    // safety: never exceed the 1 MB document limit
        const half = arr.splice(Math.ceil(arr.length / 2)); const nid = newId(); half.forEach(r => r.ck = nid); groups.set(nid, half);
        json = jsonOf(arr);
      }
    }
    for (const [id, a] of groups) { const json = jsonOf(a); if (this.saved[ds].get(id) !== json) ops.push({ id, json, n: a.length, a }); }
    const gone = [...this.saved[ds].keys()].filter(id => !groups.has(id));
    // optimistic local state first, so the echo from Firestore is recognised as ours
    const before = new Map(this.saved[ds]);
    for (const o of ops) { this.saved[ds].set(o.id, o.json); this.recs[ds].set(o.id, o.a); }
    for (const id of gone) { this.saved[ds].delete(id); this.recs[ds].delete(id); }
    const col = this.db.collection(ds + '_chunks'), stamp = firebase.firestore.FieldValue.serverTimestamp(), by = this.user ? this.user.email : '';
    try {
      let batch = this.db.batch(), size = 0, count = 0;
      const commitB = async () => { if (count) await batch.commit(); batch = this.db.batch(); size = 0; count = 0; };
      for (const o of ops) {
        const sz = bytes(o.json); if (size + sz > 7 * 1024 * 1024 || count >= 100) await commitB();
        batch.set(col.doc(o.id), { json: o.json, n: o.n, upd: stamp, by }); size += sz; count++;
      }
      for (const id of gone) { if (count >= 400) await commitB(); batch.delete(col.doc(id)); count++; }
      await commitB();
    } catch (e) {
      for (const o of ops) before.has(o.id) ? this.saved[ds].set(o.id, before.get(o.id)) : this.saved[ds].delete(o.id);   // make the next save retry
      throw e;
    }
  }
};
function persist(ds) { clearTimeout(Cloud.timers[ds]); Cloud.setState('Saving…'); Cloud.timers[ds] = setTimeout(() => Cloud.flush(ds), 600); }

/* ---------- login screen ---------- */
function showLogin(msg) {
  $('#loader').hidden = true; $('#login').hidden = false;
  const e = $('#lgErr'); e.hidden = !msg; e.textContent = msg || '';
  $('#userEmail').textContent = '-'; setTimeout(() => $('#lgEmail').focus(), 50);
}
function authMessage(e) {
  const c = (e && e.code) || '';
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(c)) return 'Wrong email or password.';
  if (c.includes('too-many-requests')) return 'Too many tries. Wait a few minutes or reset your password.';
  if (c.includes('network')) return 'Cannot reach Firebase. Check your internet connection.';
  if (c.includes('user-disabled')) return 'This account is disabled.';
  return (e && e.message) || 'Could not sign in.';
}
function wireLogin() {
  $('#loginForm').addEventListener('submit', async ev => {
    ev.preventDefault(); const em = $('#lgEmail').value.trim(), pw = $('#lgPass').value;
    if (!em || !pw) { showLogin('Enter your email and password.'); return; }
    $('#lgBtn').disabled = true; $('#lgBtn').textContent = 'Signing in…';
    try { await Cloud.auth.signInWithEmailAndPassword(em, pw); $('#lgErr').hidden = true; $('#lgPass').value = ''; }
    catch (e) { showLogin(authMessage(e)); }
    $('#lgBtn').disabled = false; $('#lgBtn').textContent = 'Sign in';
  });
  $('#lgReset').onclick = async () => {
    const em = $('#lgEmail').value.trim(); if (!em) { showLogin('Type your email first, then click Forgot password.'); return; }
    try { await Cloud.auth.sendPasswordResetEmail(em); const e = $('#lgErr'); e.hidden = false; e.style.color = 'var(--ok)'; e.textContent = 'Password reset email sent. Check your inbox.'; }
    catch (e) { showLogin(authMessage(e)); }
  };
}
function showSetup() {
  $('#loader').hidden = false;
  $('#loader').innerHTML = `<div style="max-width:520px;text-align:left;padding:0 20px"><b style="font:800 20px var(--font-d);color:var(--ink)">Connect Firebase first</b>
   <p>Open <span class="mono">public/firebase-config.js</span>, paste your Firebase web app settings, and reload.</p>
   <p style="font-size:12.5px">Firebase console → Project settings → Your apps → Web app → <i>firebaseConfig</i>. The README explains every step.</p></div>`;
}
