/* ================= theme + wiring + boot ================= */
function effectiveTheme() { const a = document.documentElement.getAttribute('data-theme'); return a || (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light'); }
function setThemeIcon() { const b = $('#themeBtn span'); if (b) b.innerHTML = icon(effectiveTheme() === 'dark' ? 'sun' : 'moon'); }
function initTheme() { try { const t = localStorage.getItem('kbc-theme'); if (t) document.documentElement.setAttribute('data-theme', t); } catch (e) {} setThemeIcon(); }

function handleIncoming(file) {
  if (!file) return;
  const m = $('#modalRoot .modal');
  if (m && UPRUN && m.getAttribute('aria-label') === 'Upload & Sync') UPRUN(file); else openUpload(file);
}

function wire() {
  hydrateIcons();
  $('#themeBtn').onclick = () => {
    const t = effectiveTheme() === 'dark' ? 'light' : 'dark'; document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem('kbc-theme', t); } catch (e) {} setThemeIcon(); PAGES[CUR].render();
  };
  $('#signoutBtn').onclick = async () => { if (Cloud.auth) { await Cloud.auth.signOut(); } };
  wireLogin();
  $('#uploadBtn').onclick = () => openUpload();
  $('#fileInput').onchange = e => { const f = e.target.files && e.target.files[0]; e.target.value = ''; handleIncoming(f); };
  $('#addBtn').onclick = () => PAGES[CUR].add_ && PAGES[CUR].add_();
  $('#exportBtn').onclick = e => { e.stopPropagation(); $('#exportMenu').hidden ? openExportMenu() : closeExportMenu(); };
  $('#exportMenu').onclick = e => { const b = e.target.closest('[data-mi]'); if (!b) return; closeExportMenu(); menuItems[+b.dataset.mi].run(); };
  document.addEventListener('click', e => { if (!e.target.closest('#exportMenu')) closeExportMenu(); });
  let dc = 0; const veil = $('#dropveil'); const hasFiles = e => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
  window.addEventListener('dragenter', e => { if (!hasFiles(e)) return; e.preventDefault(); dc++; veil.classList.add('show'); });
  window.addEventListener('dragleave', e => { if (!hasFiles(e)) return; dc--; if (dc <= 0) veil.classList.remove('show'); });
  window.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
  window.addEventListener('drop', e => { if (!hasFiles(e)) return; e.preventDefault(); dc = 0; veil.classList.remove('show'); handleIncoming(e.dataTransfer.files[0]); });
  window.addEventListener('hashchange', route);
  matchMedia('(prefers-color-scheme:dark)').addEventListener?.('change', () => { setThemeIcon(); PAGES[CUR].render(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && todayNum() !== TODAY) { rebuildView(); refreshAll(); } });
}

(function boot() {
  initTheme(); wire();
  const bad = m => { $('#loader').hidden = false; $('#loader').innerHTML = `<div style="max-width:440px"><b style="font:700 18px var(--font-d);color:var(--bad)">${m}</b><p>This website loads its libraries from the internet. Connect to the internet and reload the page.</p></div>`; };
  if (typeof XLSX === 'undefined' || typeof Chart === 'undefined' || typeof JSZip === 'undefined') return bad('Could not load the Excel and chart libraries');
  if (typeof firebase === 'undefined') return bad('Could not load Firebase');
  if (!Cloud.configured()) return showSetup();
  Cloud.init();
  Cloud.auth.onAuthStateChanged(async u => {
    if (!u) { Cloud.user = null; Cloud.stop(); refreshAll(); showLogin(); return; }
    Cloud.user = u; $('#login').hidden = true; $('#loader').hidden = false;
    $('#loader').innerHTML = '<div><div class="spin"></div><b style="font:700 16px var(--font-d);color:var(--ink)">Loading your data from Firebase…</b></div>';
    $('#userEmail').textContent = u.email || '-'; $('#userEmail').title = u.email || '';
    try {
      await Cloud.start();
      rebuildView(); fillLists(); route(); refreshAll(); $('#loader').hidden = true;
    } catch (e) {
      console.error(e);
      $('#loader').innerHTML = `<div style="max-width:460px"><b style="font:700 18px var(--font-d);color:var(--bad)">Could not load the data</b><p>${esc(Cloud.friendly(e))}</p><button class="btn" id="lo">Sign out</button></div>`;
      $('#lo').onclick = () => Cloud.auth.signOut();
    }
  });
})();
