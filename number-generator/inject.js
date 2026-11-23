(function () {
  const VERSION = 3;
  const HOST_ID = '__rng_host';
  const CLOSE_GLYPH = String.fromCharCode(0x00D7); // multiplication cross

  // Version upgrade: tear down stale instance.
  if (window.__rng && window.__rng.version !== VERSION) {
    try { window.__rng.deactivate(); } catch (e) {}
    window.__rng = null;
  }
  // Already active: toggle off.
  if (window.__rng) {
    window.__rng.deactivate();
    return;
  }

  // Session state persists across modal toggles in the same tab,
  // but remains strictly in-memory (no localStorage, no chrome.storage).
  const session = window.__rng_session || (window.__rng_session = {
    pool: new Set(),
    history: [],
    lastNumber: ''
  });

  // Rejection sampling for uniform random digits 0-9 without modulo bias.
  // 256 is not divisible by 10. Largest multiple of 10 <= 256 is 250.
  // Bytes 0-249 have equal probability for (byte % 10). Bytes >= 250 are rejected.
  function generateDigitString(length) {
    let result = '';
    const buf = new Uint8Array(Math.max(length * 2, 32));
    let bufIdx = buf.length;
    while (result.length < length) {
      if (bufIdx >= buf.length) {
        crypto.getRandomValues(buf);
        bufIdx = 0;
      }
      const val = buf[bufIdx++];
      if (val < 250) {
        result += String(val % 10);
      }
    }
    return result;
  }

  // Format digit string into readable groups (e.g. 8 digits -> "4821 9035", 10 digits -> "4821 903 576").
  function formatGroupedDigits(str) {
    if (!str || str.length <= 4) return str || '';
    if (str.length === 8) {
      return str.slice(0, 4) + ' ' + str.slice(4);
    }
    const rem = str.length % 3;
    const firstChunkLen = rem === 1 ? 4 : (rem === 2 ? 2 : 3);
    const parts = [str.slice(0, firstChunkLen)];
    for (let i = firstChunkLen; i < str.length; i += 3) {
      parts.push(str.slice(i, i + 3));
    }
    return parts.join(' ');
  }

  // Clipboard copy with navigator.clipboard and execCommand textarea fallback.
  function copyText(text, onDone) {
    function fallback() {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.cssText = 'position:fixed;top:-100px;left:0;opacity:0;';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      ta.remove();
      if (onDone) onDone();
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(onDone, fallback);
      } else {
        fallback();
      }
    } catch (e) {
      fallback();
    }
  }

  // Create host element and attach shadow root.
  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;z-index:2147483647;pointer-events:none;';
  document.body.appendChild(host);

  const shadow = host.attachShadow({ mode: 'open' });

  // Stylesheet
  const style = document.createElement('style');
  style.textContent = [
    ':host { all: initial; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; }',
    '* { box-sizing: border-box; margin: 0; padding: 0; }',
    '.rng-modal {',
    '  position: fixed;',
    '  top: 50%;',
    '  left: 50%;',
    '  transform: translate(-50%, -50%);',
    '  width: 360px;',
    '  max-width: calc(100vw - 32px);',
    '  background: var(--bg);',
    '  color: var(--fg);',
    '  border: 1px solid var(--border);',
    '  border-radius: 14px;',
    '  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.28), 0 0 0 1px rgba(0, 0, 0, 0.08);',
    '  padding: 18px 20px 16px;',
    '  pointer-events: auto;',
    '  user-select: none;',
    '}',
    ':host {',
    '  --bg: #ffffff;',
    '  --fg: #1e293b;',
    '  --muted: #64748b;',
    '  --border: #e2e8f0;',
    '  --card-bg: #f8fafc;',
    '  --hover-bg: #f1f5f9;',
    '  --btn-primary: #2563eb;',
    '  --btn-primary-hover: #1d4ed8;',
    '  --btn-primary-fg: #ffffff;',
    '  --status-fg: #059669;',
    '  --status-err: #dc2626;',
    '}',
    '@media (prefers-color-scheme: dark) {',
    '  :host {',
    '    --bg: #1e293b;',
    '    --fg: #f8fafc;',
    '    --muted: #94a3b8;',
    '    --border: #334155;',
    '    --card-bg: #0f172a;',
    '    --hover-bg: #334155;',
    '    --btn-primary: #3b82f6;',
    '    --btn-primary-hover: #2563eb;',
    '    --btn-primary-fg: #ffffff;',
    '    --status-fg: #34d399;',
    '    --status-err: #f87171;',
    '  }',
    '}',
    '.rng-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 14px; }',
    '.rng-title { font-size: 14px; font-weight: 700; letter-spacing: -0.2px; }',
    '.rng-close {',
    '  background: transparent;',
    '  border: none;',
    '  color: var(--muted);',
    '  cursor: pointer;',
    '  font-size: 18px;',
    '  line-height: 1;',
    '  width: 26px;',
    '  height: 26px;',
    '  border-radius: 6px;',
    '  display: flex;',
    '  align-items: center;',
    '  justify-content: center;',
    '}',
    '.rng-close:hover { background: var(--hover-bg); color: var(--fg); }',
    '.rng-display {',
    '  background: var(--card-bg);',
    '  border: 1px solid var(--border);',
    '  border-radius: 10px;',
    '  padding: 14px 10px;',
    '  text-align: center;',
    '  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;',
    '  font-size: 20px;',
    '  font-weight: 700;',
    '  letter-spacing: 1px;',
    '  color: var(--fg);',
    '  min-height: 52px;',
    '  display: flex;',
    '  align-items: center;',
    '  justify-content: center;',
    '  word-break: break-all;',
    '  margin-bottom: 8px;',
    '}',
    '.rng-display.placeholder { color: var(--muted); font-size: 14px; font-weight: 500; font-family: inherit; }',
    '.rng-status {',
    '  font-size: 12px;',
    '  min-height: 18px;',
    '  text-align: center;',
    '  margin-bottom: 12px;',
    '  color: var(--status-fg);',
    '  font-weight: 500;',
    '}',
    '.rng-status.err { color: var(--status-err); }',
    '.rng-controls { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }',
    '.rng-digits-group { display: flex; align-items: center; gap: 6px; font-size: 13px; color: var(--muted); }',
    '.rng-digits-input {',
    '  width: 52px;',
    '  padding: 6px 8px;',
    '  font-size: 13px;',
    '  font-weight: 600;',
    '  text-align: center;',
    '  background: var(--card-bg);',
    '  color: var(--fg);',
    '  border: 1px solid var(--border);',
    '  border-radius: 6px;',
    '  outline: none;',
    '}',
    '.rng-digits-input:focus { border-color: var(--btn-primary); }',
    '.rng-btn {',
    '  flex: 1;',
    '  padding: 8px 12px;',
    '  border-radius: 7px;',
    '  font-size: 13px;',
    '  font-weight: 600;',
    '  cursor: pointer;',
    '  border: 1px solid transparent;',
    '  transition: background 0.15s ease;',
    '}',
    '.rng-btn-primary { background: var(--btn-primary); color: var(--btn-primary-fg); }',
    '.rng-btn-primary:hover { background: var(--btn-primary-hover); }',
    '.rng-btn-secondary { background: var(--card-bg); color: var(--fg); border-color: var(--border); }',
    '.rng-btn-secondary:hover { background: var(--hover-bg); }',
    '.rng-history-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; font-size: 12px; color: var(--muted); }',
    '.rng-clear-btn { background: none; border: none; font-size: 12px; color: var(--muted); cursor: pointer; padding: 2px 4px; border-radius: 4px; }',
    '.rng-clear-btn:hover { color: var(--fg); background: var(--hover-bg); }',
    '.rng-history-list {',
    '  max-height: 120px;',
    '  overflow-y: auto;',
    '  border: 1px solid var(--border);',
    '  border-radius: 8px;',
    '  background: var(--card-bg);',
    '}',
    '.rng-history-item {',
    '  padding: 6px 10px;',
    '  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;',
    '  font-size: 12px;',
    '  display: flex;',
    '  align-items: center;',
    '  justify-content: space-between;',
    '  cursor: pointer;',
    '  border-bottom: 1px solid var(--border);',
    '  transition: background 0.1s ease;',
    '}',
    '.rng-history-item:last-child { border-bottom: none; }',
    '.rng-history-item:hover { background: var(--hover-bg); }',
    '.rng-history-hint { font-size: 11px; color: var(--muted); font-family: inherit; }',
    '.rng-history-empty { padding: 12px; text-align: center; color: var(--muted); font-size: 12px; }'
  ].join('\n');
  shadow.appendChild(style);

  // Modal container
  const modal = document.createElement('div');
  modal.className = 'rng-modal';

  // Shield clicks from the host page
  modal.addEventListener('mousedown', function (e) { e.stopPropagation(); });
  modal.addEventListener('mouseup',   function (e) { e.stopPropagation(); });
  modal.addEventListener('click',     function (e) { e.stopPropagation(); });

  modal.innerHTML = [
    '<div class="rng-header">',
    '  <div class="rng-title">Random Number Generator</div>',
    '  <button class="rng-close" title="Close (Esc)" aria-label="Close">' + CLOSE_GLYPH + '</button>',
    '</div>',
    '<div class="rng-display placeholder">Press Generate or Space</div>',
    '<div class="rng-status"></div>',
    '<div class="rng-controls">',
    '  <button class="rng-btn rng-btn-primary rng-gen-btn">Generate</button>',
    '  <button class="rng-btn rng-btn-secondary rng-copy-btn">Copy</button>',
    '  <div class="rng-digits-group">',
    '    <label for="rng-digits">Digits</label>',
    '    <input id="rng-digits" class="rng-digits-input" type="number" min="1" max="30" value="8">',
    '  </div>',
    '</div>',
    '<div class="rng-history-header">',
    '  <span>History (last 20)</span>',
    '  <button class="rng-clear-btn">Clear</button>',
    '</div>',
    '<div class="rng-history-list"></div>'
  ].join('\n');

  shadow.appendChild(modal);

  // References
  const displayEl   = modal.querySelector('.rng-display');
  const statusEl    = modal.querySelector('.rng-status');
  const genBtn      = modal.querySelector('.rng-gen-btn');
  const copyBtn     = modal.querySelector('.rng-copy-btn');
  const digitsInput = modal.querySelector('.rng-digits-input');
  const clearBtn    = modal.querySelector('.rng-clear-btn');
  const closeBtn    = modal.querySelector('.rng-close');
  const historyList = modal.querySelector('.rng-history-list');

  let statusTimer = null;
  function setStatus(msg, isError) {
    if (statusTimer) clearTimeout(statusTimer);
    statusEl.textContent = msg || '';
    if (isError) {
      statusEl.classList.add('err');
    } else {
      statusEl.classList.remove('err');
    }
    if (msg) {
      statusTimer = setTimeout(function () {
        statusEl.textContent = '';
      }, 2500);
    }
  }

  function getDigitsCount() {
    let val = parseInt(digitsInput.value, 10);
    if (isNaN(val) || val < 1) val = 1;
    if (val > 30) val = 30;
    digitsInput.value = val;
    return val;
  }

  function renderHistory() {
    if (session.history.length === 0) {
      historyList.innerHTML = '<div class="rng-history-empty">No numbers generated yet</div>';
      return;
    }
    historyList.innerHTML = '';
    for (let i = 0; i < session.history.length; i++) {
      const raw = session.history[i];
      const item = document.createElement('div');
      item.className = 'rng-history-item';
      item.title = 'Click to copy';

      const numSpan = document.createElement('span');
      numSpan.textContent = formatGroupedDigits(raw);

      const hintSpan = document.createElement('span');
      hintSpan.className = 'rng-history-hint';
      hintSpan.textContent = 'copy';

      item.appendChild(numSpan);
      item.appendChild(hintSpan);

      item.addEventListener('click', function () {
        copyText(raw, function () {
          setStatus('Copied ' + raw + ' to clipboard');
        });
      });
      historyList.appendChild(item);
    }
  }

  function renderCurrent(rawNum) {
    if (!rawNum) {
      displayEl.className = 'rng-display placeholder';
      displayEl.textContent = 'Press Generate or Space';
    } else {
      displayEl.className = 'rng-display';
      displayEl.textContent = formatGroupedDigits(rawNum);
    }
  }

  function generate() {
    const len = getDigitsCount();
    const MAX_REROLLS = 1000;
    let candidate = '';
    let found = false;

    for (let i = 0; i < MAX_REROLLS; i++) {
      candidate = generateDigitString(len);
      if (!session.pool.has(candidate)) {
        found = true;
        break;
      }
    }

    if (!found) {
      setStatus('Pool exhausted', true);
      return;
    }

    session.pool.add(candidate);
    session.lastNumber = candidate;
    session.history.unshift(candidate);
    if (session.history.length > 20) {
      session.history.pop();
    }

    renderCurrent(candidate);
    renderHistory();

    copyText(candidate, function () {
      setStatus('Copied to clipboard');
    });
  }

  // Event handlers
  genBtn.addEventListener('click', generate);

  copyBtn.addEventListener('click', function () {
    if (!session.lastNumber) {
      setStatus('No number to copy', true);
      return;
    }
    copyText(session.lastNumber, function () {
      setStatus('Copied to clipboard');
    });
  });

  clearBtn.addEventListener('click', function () {
    session.pool.clear();
    session.history = [];
    session.lastNumber = '';
    renderCurrent('');
    renderHistory();
    setStatus('History cleared');
  });

  closeBtn.addEventListener('click', function () {
    deactivate();
  });

  // Global keydown listener
  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      deactivate();
      return;
    }
    if (e.key === ' ' || e.key === 'Enter') {
      // Don't trigger Generate when user is typing in digits input
      if (shadow.activeElement === digitsInput) {
        return;
      }
      e.preventDefault();
      generate();
    }
  }
  document.addEventListener('keydown', onKeyDown, true);

  // Deactivate and teardown
  function deactivate() {
    document.removeEventListener('keydown', onKeyDown, true);
    if (host.parentNode) {
      host.parentNode.removeChild(host);
    }
    window.__rng = null;
  }

  // Initial render
  if (session.lastNumber) {
    renderCurrent(session.lastNumber);
  }
  renderHistory();

  // Expose singleton
  window.__rng = {
    version: VERSION,
    deactivate: deactivate
  };
})();
