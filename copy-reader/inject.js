(function () {
  'use strict';

  const VERSION = '1.2';
  const prev = window.__crd;
  if (prev) {
    // Already running: the icon opens the reader again.
    if (prev.version === VERSION) {
      prev.show();
      return;
    }
    prev.teardown();
    window.__crd = null;
  }

  const PLAY = String.fromCharCode(0x25B6) + ' Play';
  const PAUSE = String.fromCharCode(0x23F8) + ' Pause';
  const SPEEDS = [1, 1.25, 1.5, 2];

  const CSS = `
    :host { all: initial; --paper: #fbfbf8; --ink: #15181e; --rule: #cfd1cc; --hl: #fbe9a6; --size: 16px; }
    @media (prefers-color-scheme: dark) {
      :host { --paper: #171b22; --ink: #e9e7e1; --rule: #2c323c; --hl: #4a4220; }
    }
    * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, sans-serif; }
    .scrim { position: fixed; inset: 0; z-index: 2147483647; background: rgba(0,0,0,.42);
      display: flex; align-items: center; justify-content: center; padding: 20px; }
    .modal { width: 100%; max-width: 680px; max-height: 80vh; display: flex; flex-direction: column;
      background: var(--paper); color: var(--ink); border: 1px solid var(--rule); border-radius: 10px;
      box-shadow: 0 16px 36px rgba(0,0,0,.28); outline: none; }
    .bar { display: flex; gap: 8px; align-items: center; padding: 10px 14px; border-bottom: 1px solid var(--rule); }
    .spacer { flex: 1; }
    button { font-size: 13px; color: var(--ink); background: transparent; border: 1px solid var(--rule);
      border-radius: 7px; padding: 5px 10px; cursor: pointer; }
    .body { overflow-y: auto; padding: 18px 22px; font-size: var(--size); line-height: 1.75; }
    p { margin-bottom: 14px; white-space: pre-wrap; }
    p:last-child { margin-bottom: 0; }
    span { font-size: inherit; border-radius: 4px; cursor: pointer; }
    span.active { background: var(--hl); }
  `;

  let host = null;
  let sentences = [];
  let current = 0;
  let playing = false;
  let speed = 1;
  let fontSize = 16;
  let playBtn = null;
  let live = null;
  let autoStart = null;
  let lastText = '';

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function notify(message) {
    const tip = el('div', '', message);
    tip.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;' +
      'background:#15181e;color:#fff;font:13px system-ui,sans-serif;padding:9px 14px;border-radius:8px;';
    document.documentElement.appendChild(tip);
    setTimeout(() => tip.remove(), 2200);
  }

  function split(text) {
    const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
    return Array.from(segmenter.segment(text), (s) => s.segment).filter((s) => s.trim());
  }

  function stop() {
    clearTimeout(autoStart);
    playing = false;
    window.speechSynthesis.cancel();
    if (playBtn) playBtn.textContent = PLAY;
  }

  function speak(index) {
    stop();
    if (index >= sentences.length) { current = 0; return; }
    current = index;
    sentences.forEach((s, i) => s.classList.toggle('active', i === index));
    sentences[index].scrollIntoView({ block: 'nearest' });

    // Bracketed bits such as [0:04:29] or [Music] are not read aloud.
    const utterance = new SpeechSynthesisUtterance(sentences[index].textContent.replace(/\[[^\]]*\]/g, ''));
    utterance.rate = speed;
    // cancel() also fires onend/onerror, so only the live utterance may advance.
    utterance.onend = () => { if (playing && utterance === live) speak(index + 1); };
    live = utterance;
    playing = true;
    playBtn.textContent = PAUSE;
    window.speechSynthesis.speak(utterance);
  }

  function toggle() {
    if (playing) stop();
    else speak(current);
  }

  function close() {
    if (!host) return;
    stop();
    host.remove();
    host = null;
    playBtn = null;
  }

  function setSize(size) {
    fontSize = Math.min(28, Math.max(12, size));
    if (host) host.style.setProperty('--size', fontSize + 'px');
  }

  function changeSize(delta) {
    setSize(fontSize + delta);
    chrome.storage.local.set({ copyReaderFontSize: fontSize });
  }

  function open(text) {
    close();
    lastText = text;
    sentences = [];
    current = 0;

    host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    const scrim = el('div', 'scrim');
    const modal = el('div', 'modal');
    modal.tabIndex = -1;
    const bar = el('div', 'bar');
    const body = el('div', 'body');

    playBtn = el('button', '', PLAY);
    playBtn.onclick = toggle;
    const speedBtn = el('button', '', speed + 'x');
    speedBtn.onclick = () => {
      speed = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
      speedBtn.textContent = speed + 'x';
      if (playing) speak(current);
    };
    const smaller = el('button', '', 'A-');
    smaller.onclick = () => changeSize(-1);
    const larger = el('button', '', 'A+');
    larger.onclick = () => changeSize(1);
    const closeBtn = el('button', '', 'Close');
    closeBtn.onclick = close;
    bar.append(playBtn, speedBtn, el('div', 'spacer'), smaller, larger, closeBtn);

    text.split(/\n\s*\n/).filter((block) => block.trim()).forEach((block) => {
      const p = el('p');
      split(block.trim()).forEach((sentence) => {
        const span = el('span', '', sentence);
        const index = sentences.push(span) - 1;
        span.onclick = () => {
          if (playing && current === index) stop();
          else speak(index);
        };
        p.appendChild(span);
      });
      body.appendChild(p);
    });

    modal.append(bar, body);
    scrim.appendChild(modal);
    scrim.addEventListener('mousedown', (e) => { if (e.target === scrim) close(); });
    root.append(el('style', '', CSS), scrim);
    document.documentElement.appendChild(host);
    setSize(fontSize);
    modal.focus();
    autoStart = setTimeout(() => speak(0), 500);
  }

  // Opens with the highlighted text, or else the text last read on this page.
  function show() {
    const text = String(window.getSelection()).trim() || lastText;
    if (text) open(text);
    else notify('Copy Reader ready: highlight text and copy it');
  }

  // The copy itself is left alone, so the clipboard still gets the text.
  function onCopy() {
    // Copies out of text boxes are skipped: Page Scraper copies its result that way.
    const focused = document.activeElement;
    if (focused && (focused.tagName === 'TEXTAREA' || focused.tagName === 'INPUT')) return;
    const text = String(window.getSelection()).trim();
    // Copying from inside the reader must not reopen it.
    if (text && !(host && document.activeElement === host)) open(text);
  }

  function onKey(e) {
    if (!host || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key !== 'Escape' && e.key !== ' ') return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') close();
    else toggle();
  }

  function teardown() {
    close();
    document.removeEventListener('copy', onCopy, true);
    window.removeEventListener('keydown', onKey, true);
  }

  document.addEventListener('copy', onCopy, true);
  window.addEventListener('keydown', onKey, true);
  window.__crd = { version: VERSION, teardown, show };

  chrome.storage.local.get('copyReaderFontSize').then((stored) => {
    setSize(stored.copyReaderFontSize || fontSize);
  });

  show();
})();
