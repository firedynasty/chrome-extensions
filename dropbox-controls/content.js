(function () {
  'use strict';

  // Singleton: re-injection (toolbar click) just toggles the live instance.
  if (window.__dbxLoop) { window.__dbxLoop.toggle(); return; }

  const BAR_ID = 'dbx-loop-bar';
  const SPEEDS = [1, 0.75, 0.5, 0.25];

  let barEl = null;
  let visible = false;
  let looping = false;
  let aTime = null;   // seconds or null
  let bTime = null;
  let tick = null;
  let lastQuickviewId = null;

  // ── video discovery ──────────────────────────────────────────────────────
  // The quickview player is an HTML5 <video> in the main document; pick the
  // largest visible one so thumbnails/hidden players don't win. Fall back to
  // same-origin iframes just in case Dropbox moves the preview player.

  function findVideoIn(root) {
    let best = null, bestArea = 0;
    root.querySelectorAll('video').forEach(v => {
      const r = v.getBoundingClientRect();
      const area = r.width * r.height;
      if (area > bestArea) { best = v; bestArea = area; }
    });
    return best;
  }

  function video() {
    const v = findVideoIn(document);
    if (v) return v;
    for (const f of document.querySelectorAll('iframe')) {
      try {
        const d = f.contentDocument;
        if (d) { const iv = findVideoIn(d); if (iv) return iv; }
      } catch (e) { /* cross-origin */ }
    }
    return null;
  }

  // ── time helpers ─────────────────────────────────────────────────────────

  function fmtTime(sec) {
    if (sec === null || !isFinite(sec) || sec < 0) return '--:--';
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = (sec % 60);
    const ss = (s < 10 ? '0' : '') + s.toFixed(1).replace(/\.0$/, '');
    const mm = String(m).padStart(h ? 2 : 1, '0');
    return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  // Accepts "90", "90.5", "1:30", "1:30.5", "1:02:30"
  function parseTime(str) {
    const t = (str || '').trim();
    if (!t) return null;
    if (!/^(\d+:)?(\d+:)?\d+(\.\d+)?$/.test(t)) return null;
    const parts = t.split(':').map(Number);
    if (parts.some(n => !isFinite(n))) return null;
    if (parts.length === 1) return parts[0];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }

  // ── per-file persistence (keyed by quickview file id) ────────────────────

  function quickviewId() {
    try {
      const qv = new URLSearchParams(location.search).get('quickview');
      return qv || null; // e.g. "id:ytSf767IiJEAAAAAAAMkJA"
    } catch (e) { return null; }
  }

  function storageKey(id) { return '__dbxloop_' + id; }

  function saveAB() {
    const id = quickviewId();
    if (!id) return;
    try {
      if (aTime === null && bTime === null) localStorage.removeItem(storageKey(id));
      else localStorage.setItem(storageKey(id), JSON.stringify({ a: aTime, b: bTime }));
    } catch (e) {}
  }

  function loadAB() {
    const id = quickviewId();
    if (!id) { aTime = null; bTime = null; return; }
    try {
      const raw = localStorage.getItem(storageKey(id));
      const obj = raw ? JSON.parse(raw) : null;
      aTime = obj && isFinite(obj.a) ? obj.a : null;
      bTime = obj && isFinite(obj.b) ? obj.b : null;
    } catch (e) { aTime = null; bTime = null; }
  }

  // ── UI ───────────────────────────────────────────────────────────────────

  let timeEl, aInput, bInput, loopBtn, speedBtn, statusEl, statusTimer;

  function flashStatus(msg, color) {
    if (!statusEl) return;
    statusEl.textContent = msg;
    statusEl.style.color = color || '#ccc';
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => { statusEl.textContent = ''; }, 2500);
  }

  function btn(label, title, onClick) {
    const b = document.createElement('button');
    b.textContent = label;
    b.title = title || '';
    Object.assign(b.style, {
      background: 'rgba(255,255,255,0.12)', color: '#fff',
      border: '1px solid rgba(255,255,255,0.25)', borderRadius: '6px',
      padding: '4px 10px', font: '13px/1.4 -apple-system, sans-serif',
      cursor: 'pointer', whiteSpace: 'nowrap',
    });
    b.addEventListener('mouseenter', () => b.style.background = 'rgba(255,255,255,0.25)');
    b.addEventListener('mouseleave', () => b.style.background = b.dataset.active === '1'
      ? 'rgba(130,80,220,0.55)' : 'rgba(255,255,255,0.12)');
    b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
    return b;
  }

  function setActive(b, on) {
    b.dataset.active = on ? '1' : '0';
    b.style.background = on ? 'rgba(130,80,220,0.55)' : 'rgba(255,255,255,0.12)';
    b.style.borderColor = on ? 'rgba(170,120,255,0.9)' : 'rgba(255,255,255,0.25)';
  }

  function timeBox(placeholder, onCommit) {
    const i = document.createElement('input');
    i.type = 'text';
    i.placeholder = placeholder;
    Object.assign(i.style, {
      width: '64px', background: 'rgba(0,0,0,0.5)', color: '#fff',
      border: '1px solid rgba(255,255,255,0.3)', borderRadius: '6px',
      padding: '4px 6px', font: '13px/1.4 -apple-system, sans-serif', textAlign: 'center',
    });
    const commit = () => {
      const secs = parseTime(i.value);
      if (i.value.trim() && secs === null) { flashStatus('Bad time (use 90, 1:30, 1:02:30)', '#e74c3c'); return; }
      onCommit(secs);
    };
    i.addEventListener('change', commit);
    i.addEventListener('keydown', (e) => {
      e.stopPropagation(); // keep Dropbox shortcuts away from typing
      if (e.key === 'Enter') { commit(); i.blur(); }
    });
    i.addEventListener('keyup', (e) => e.stopPropagation());
    i.addEventListener('keypress', (e) => e.stopPropagation());
    return i;
  }

  function refreshAB() {
    if (aInput) aInput.value = aTime === null ? '' : fmtTime(aTime);
    if (bInput) bInput.value = bTime === null ? '' : fmtTime(bTime);
  }

  function setLoop(on) {
    if (on && (aTime === null || bTime === null || bTime <= aTime)) {
      flashStatus('Set A and B first (A < B)', '#e74c3c');
      return;
    }
    looping = on;
    setActive(loopBtn, looping);
    loopBtn.textContent = looping ? 'Loop ON' : 'Loop A→B';
    if (looping) {
      const v = video();
      if (v) { v.currentTime = aTime; v.play().catch(() => {}); }
      flashStatus(`Looping ${fmtTime(aTime)} → ${fmtTime(bTime)}`, '#2ecc71');
    }
  }

  function cycleSpeed() {
    const v = video();
    if (!v) { flashStatus('No video', '#e74c3c'); return; }
    const idx = SPEEDS.indexOf(v.playbackRate);
    const next = SPEEDS[(idx + 1) % SPEEDS.length] || 1;
    v.playbackRate = next;
    speedBtn.textContent = next + 'x';
    setActive(speedBtn, next !== 1);
  }

  function nudge(sec) {
    const v = video();
    if (!v) { flashStatus('No video', '#e74c3c'); return; }
    v.currentTime = Math.max(0, Math.min(v.currentTime + sec, v.duration || Infinity));
  }

  function markA() {
    const v = video();
    if (!v) { flashStatus('No video', '#e74c3c'); return; }
    aTime = v.currentTime;
    if (bTime !== null && bTime <= aTime) bTime = null;
    refreshAB(); saveAB();
    flashStatus('A = ' + fmtTime(aTime), '#2ecc71');
  }

  function markB() {
    const v = video();
    if (!v) { flashStatus('No video', '#e74c3c'); return; }
    bTime = v.currentTime;
    refreshAB(); saveAB();
    flashStatus('B = ' + fmtTime(bTime), '#2ecc71');
  }

  function clearAB() {
    aTime = null; bTime = null;
    if (looping) setLoop(false);
    refreshAB(); saveAB();
    flashStatus('Cleared', '#ccc');
  }

  function buildBar() {
    barEl = document.createElement('div');
    barEl.id = BAR_ID;
    Object.assign(barEl.style, {
      position: 'fixed', left: '50%', top: '64px', transform: 'translateX(-50%)',
      zIndex: '2147483647', display: 'flex', alignItems: 'center', gap: '6px',
      background: 'rgba(20,20,25,0.92)', border: '1px solid rgba(255,255,255,0.2)',
      borderRadius: '10px', padding: '8px 12px', boxShadow: '0 4px 20px rgba(0,0,0,0.5)',
      font: '13px/1.4 -apple-system, sans-serif', color: '#fff', flexWrap: 'wrap',
      maxWidth: '96vw',
    });

    timeEl = document.createElement('span');
    timeEl.textContent = '--:--';
    Object.assign(timeEl.style, { minWidth: '52px', textAlign: 'center', fontVariantNumeric: 'tabular-nums' });

    aInput = timeBox('A', (secs) => { aTime = secs; refreshAB(); saveAB(); });
    bInput = timeBox('B', (secs) => { bTime = secs; refreshAB(); saveAB(); });

    loopBtn = btn('Loop A→B', 'Loop between A and B (L)', () => setLoop(!looping));
    speedBtn = btn('1x', 'Cycle speed 1x → 0.75x → 0.5x → 0.25x (S)', cycleSpeed);

    statusEl = document.createElement('span');
    Object.assign(statusEl.style, { marginLeft: '4px', fontSize: '12px' });

    const closeBtn = btn('✕', 'Hide bar', () => toggle());
    Object.assign(closeBtn.style, { padding: '4px 7px' });

    barEl.append(
      timeEl,
      btn('-5s', 'Back 5s', () => nudge(-5)),
      btn('-1s', 'Back 1s', () => nudge(-1)),
      btn('+1s', 'Forward 1s', () => nudge(1)),
      btn('+5s', 'Forward 5s', () => nudge(5)),
      btn('Set A', 'Mark loop start at current time (A)', markA),
      aInput,
      btn('Set B', 'Mark loop end at current time (B)', markB),
      bInput,
      loopBtn,
      btn('Clear', 'Clear A/B', clearAB),
      speedBtn,
      statusEl,
      closeBtn
    );
    document.documentElement.appendChild(barEl);
  }

  // ── engine: poll instead of binding, so quickview swapping <video> nodes
  // (next/prev file) never strands a listener ─────────────────────────────

  function startTick() {
    stopTick();
    tick = setInterval(() => {
      // follow quickview navigation: new file => load its saved A/B
      const id = quickviewId();
      if (id !== lastQuickviewId) {
        lastQuickviewId = id;
        if (looping) setLoop(false);
        loadAB(); refreshAB();
      }

      const v = video();
      if (timeEl) timeEl.textContent = v ? fmtTime(v.currentTime) : '--:--';
      if (speedBtn && v && SPEEDS.includes(v.playbackRate)) {
        speedBtn.textContent = v.playbackRate + 'x';
        setActive(speedBtn, v.playbackRate !== 1);
      }
      if (looping && v && aTime !== null && bTime !== null && bTime > aTime) {
        if (v.currentTime >= bTime || v.currentTime < aTime - 2) {
          v.currentTime = aTime;
        }
      }
    }, 100);
  }

  function stopTick() {
    if (tick) { clearInterval(tick); tick = null; }
  }

  // ── keyboard shortcuts (active while bar is visible) ─────────────────────

  function onKey(e) {
    if (!visible) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    const k = e.key.toLowerCase();
    if (k === 'a' && !e.metaKey && !e.ctrlKey && !e.altKey) { markA(); }
    else if (k === 'b' && !e.metaKey && !e.ctrlKey && !e.altKey) { markB(); }
    else if (k === 'l' && !e.metaKey && !e.ctrlKey && !e.altKey) { setLoop(!looping); }
    else if (k === 's' && !e.metaKey && !e.ctrlKey && !e.altKey) { cycleSpeed(); }
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  // ── show/hide ────────────────────────────────────────────────────────────

  function show() {
    if (!barEl) buildBar();
    barEl.style.display = 'flex';
    visible = true;
    lastQuickviewId = quickviewId();
    loadAB(); refreshAB();
    startTick();
  }

  function hide() {
    if (barEl) barEl.style.display = 'none';
    visible = false;
    if (looping) { looping = false; setActive(loopBtn, false); loopBtn.textContent = 'Loop A→B'; }
    stopTick();
  }

  function toggle() { visible ? hide() : show(); }

  document.addEventListener('keydown', onKey, true);
  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.action === 'toggle') toggle();
  });

  window.__dbxLoop = { toggle };
  show();
})();
