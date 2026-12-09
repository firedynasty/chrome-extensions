(function () {
  'use strict';

  const HOST_ID = '__page-reader-host';

  // Singleton guard: triggering again while the modal is open closes it and stops speech.
  const prev = window.__pageReader;
  if (prev) {
    prev.teardown();
    window.__pageReader = null;
    return;
  }
  const existingHost = document.getElementById(HOST_ID);
  if (existingHost) {
    existingHost.remove();
    return;
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let cancelled = false;

  // ---------- Adapters: each returns { title, body, summary } ----------

  async function x() {
    const MAX_SCROLLS = 5;
    const seen = {};
    const tweets = [];

    function collect() {
      document.querySelectorAll('article[data-testid="tweet"]').forEach((article) => {
        const timeElem = article.querySelector('time');
        const a = timeElem && timeElem.closest('a');
        const link = a ? a.href : '';
        const textElem = article.querySelector('[data-testid="tweetText"]');
        const text = textElem ? textElem.textContent.trim() : '';
        if (!text) return;
        const id = link || text.slice(0, 80);
        if (seen[id]) return;
        seen[id] = 1;

        let author = '', handle = '';
        const u = article.querySelector('[data-testid="User-Name"]');
        if (u) {
          u.querySelectorAll('span').forEach((s) => {
            const t = s.textContent.trim();
            if (!t) return;
            if (t.charAt(0) === '@') { if (!handle) handle = t; }
            else if (!author) author = t;
          });
        }
        const timestamp = timeElem ? (timeElem.getAttribute('datetime') || timeElem.textContent.trim()) : '';
        const g = article.querySelector('[role="group"]');
        const engagement = g ? (g.getAttribute('aria-label') || '') : '';
        tweets.push({ author, handle, text, timestamp, engagement });
      });
    }

    window.scrollTo(0, 0);
    await sleep(800);
    collect();
    for (let s = 0; s < MAX_SCROLLS && !cancelled; s++) {
      window.scrollBy(0, Math.round(window.innerHeight * 0.9));
      await sleep(900);
      collect();
    }
    if (!tweets.length) throw new Error('No tweets found. Try again on a tweet page.');

    const mainHandle = tweets[0].handle.toLowerCase();
    let replyN = 0, commentN = 0;
    let out = 'TWITTER THREAD SCRAPE\nURL: ' + location.href + '\nScraped: ' + new Date().toISOString() + '\n' + '='.repeat(70) + '\n\n';
    tweets.forEach((tw, idx) => {
      if (idx === 0) out += 'MAIN TWEET\n';
      else if (tw.handle.toLowerCase() === mainHandle) { replyN++; out += '\nTHREAD REPLY #' + replyN + '\n'; }
      else { commentN++; out += '\nCOMMENT #' + commentN + ' (other user)\n'; }
      out += 'Author: ' + tw.author + ' ' + tw.handle + '\nTime: ' + tw.timestamp + '\n';
      if (tw.engagement) out += 'Engagement: ' + tw.engagement + '\n';
      out += '\n' + tw.text + '\n' + '-'.repeat(70) + '\n';
    });
    out += '\nTotal: 1 main tweet + ' + replyN + ' thread replies + ' + commentN + ' comments\n';
    return {
      title: 'Twitter Thread (@' + (tweets[0].handle.replace(/^@/, '') || 'thread') + ')',
      body: out,
      summary: tweets.length + ' tweets (1 main + ' + replyN + ' thread replies + ' + commentN + ' comments)',
    };
  }

  function articleFrom(container, t) {
    const nodes = container.querySelectorAll('h2, h3, h4, p, li, blockquote, pre');
    const prefix = { h2: '## ', h3: '### ', h4: '#### ', li: '- ', blockquote: '> ' };
    const parts = [];
    nodes.forEach((e) => {
      if (e.closest('nav, aside, footer, form, [role="navigation"]')) return;
      if (e.querySelector('p, li, pre')) return;
      const text = e.textContent.trim();
      if (!text || text === t) return;
      parts.push((prefix[e.tagName.toLowerCase()] || '') + text);
    });
    if (!parts.length) throw new Error('No article text found on this page.');
    return {
      title: t,
      body: t + '\n' + location.href + '\n\n' + parts.join('\n\n'),
      summary: 'Article: ' + parts.length + ' blocks',
    };
  }

  function pageTitle() {
    const h1 = document.querySelector('h1');
    return h1 && h1.textContent.trim() ? h1.textContent.trim() : document.title;
  }

  function wsj() {
    const ps = document.querySelectorAll('p[data-type="paragraph"]');
    if (!ps.length) throw new Error('No article paragraphs found (wsj() expects p[data-type="paragraph"]).');
    let c = ps[0];
    for (let i = 1; i < ps.length; i++) {
      while (c && !c.contains(ps[i])) c = c.parentElement;
    }
    return articleFrom(c || document.body, pageTitle());
  }

  function article() {
    const c = document.querySelector('article, main, [role="main"]') || document.body;
    return articleFrom(c, pageTitle());
  }

  function youtube() {
    const toHMS = (ts) => {
      const p = ts.split(':').map(Number).reverse();
      return (p[2] || 0) + ':' + String(p[1] || 0).padStart(2, '0') + ':' + String(p[0] || 0).padStart(2, '0');
    };
    let segs = document.querySelectorAll('ytd-transcript-segment-renderer');
    let tsSel = '.segment-timestamp', txSel = '.segment-text';
    if (!segs.length) {
      segs = document.querySelectorAll('transcript-segment-view-model');
      tsSel = '.ytwTranscriptSegmentViewModelTimestamp';
      txSel = 'span[role="text"]';
    }
    if (!segs.length) throw new Error('No transcript found. Open the transcript panel first.');

    const url = location.href.split('&t=')[0];
    let out = url + '\n\n';
    let n = 0;
    segs.forEach((s) => {
      const ts = ((s.querySelector(tsSel) || {}).textContent || '').trim();
      const tx = ((s.querySelector(txSel) || {}).textContent || '').trim();
      if (!ts || !tx) return;
      out += '[' + toHMS(ts) + '] ' + tx + '\n\n';
      n++;
    });
    if (!n) throw new Error('Transcript segments found but empty.');
    return {
      title: pageTitle() || 'YouTube Transcript',
      body: out.trim(),
      summary: 'Transcript: ' + n + ' segments',
    };
  }

  async function devto() {
    const m = location.href.match(/^https?:\/\/dev\.to\/([^/]+)\/([^/?#]+)/);
    if (!m) throw new Error('devto() expects a dev.to article URL (dev.to/user/slug).');
    const resp = await fetch('https://dev.to/api/articles/' + m[1] + '/' + m[2]);
    if (!resp.ok) throw new Error('dev.to API returned ' + resp.status);
    const data = await resp.json();
    const tags = Array.isArray(data.tag_list)
      ? data.tag_list
      : (data.tag_list || '').split(',').map((t) => t.trim()).filter(Boolean);
    const frontmatter = [
      '---',
      'title: "' + data.title.replace(/"/g, '\\"') + '"',
      'author: "' + data.user.name + '"',
      'published: "' + data.published_at + '"',
      'tags: [' + tags.map((t) => '"' + t + '"').join(', ') + ']',
      'canonical: "' + data.url + '"',
      '---',
      '',
    ].join('\n');
    return {
      title: data.title || pageTitle(),
      body: frontmatter + (data.body_markdown || ''),
      summary: 'dev.to article: ' + data.title,
    };
  }

  const HELPERS = { x, wsj, youtube, devto, article };
  const DEFAULT_HELPER = 'article';

  function parseRules(text) {
    const rules = [];
    (text || '').split('\n').forEach((line) => {
      const m = line.match(/^\s*"([^"]+)"\s*:\s*"([^"]*)"/);
      if (!m) return;
      const fn = m[2].match(/(\w+)\s*\(\s*\)/);
      if (!fn) return;
      const re = new RegExp('^' + m[1].replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i');
      rules.push({ pattern: m[1], re, helper: fn[1] });
    });
    return rules;
  }

  function pickHelper() {
    const rule = parseRules(window.__scrRules).find((r) => r.re.test(location.href));
    return rule ? rule.helper : DEFAULT_HELPER;
  }

  async function runScrape() {
    const name = pickHelper();
    const fn = HELPERS[name];
    if (!fn) throw new Error('distinguish.txt names helper "' + name + '()" but it does not exist. Available: ' + Object.keys(HELPERS).join(', ') + '.');
    const res = await fn();
    res.summary = name + '(): ' + res.summary;
    return res;
  }

  // ---------- Text Processing & Sentence Segmentation ----------

  function calcWordCount(text) {
    if (!text) return 0;
    const match = text.trim().match(/\S+/g);
    return match ? match.length : 0;
  }

  function formatWords(count) {
    return count === 1 ? '1 word' : count.toLocaleString() + ' words';
  }

  function splitIntoSentences(text) {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      const segmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
      const segments = Array.from(segmenter.segment(text));
      return segments.map((s) => s.segment.trim()).filter(Boolean);
    }
    const matches = text.match(/[^.!?]+[.!?]+(\s+|$)|[^.!?]+$/g);
    return matches ? matches.map((s) => s.trim()).filter(Boolean) : [text.trim()];
  }

  // ---------- Position Memory (localStorage per URL) ----------

  // YouTube watch pages share one pathname, so the video id is part of the key.
  const isYouTube = /(^|\.)youtube\.com$/.test(location.hostname);
  const videoId = isYouTube && new URLSearchParams(location.search).get('v');
  const STORAGE_KEY = 'page_reader_pos_' + location.origin + location.pathname + (videoId ? '?v=' + videoId : '');

  function getVideo() {
    return document.querySelector('video.html5-main-video') || document.querySelector('video');
  }

  function fmtTime(sec) {
    if (!isFinite(sec) || sec < 0) return '--:--';
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = Math.floor(sec % 60);
    const mm = String(m).padStart(h ? 2 : 1, '0');
    const ss = String(s).padStart(2, '0');
    return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  }

  function saveProgress(index) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ index, ts: Date.now() }));
    } catch (e) {}
  }

  function loadProgress(total) {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return 0;
      const data = JSON.parse(raw);
      if (typeof data.index === 'number' && data.index >= 0 && data.index < total) {
        return data.index;
      }
    } catch (e) {}
    return 0;
  }

  // ---------- Modal Setup inside Shadow DOM ----------

  const host = document.createElement('div');
  host.id = HOST_ID;
  const shadow = host.attachShadow({ mode: 'open' });

  const style = document.createElement('style');
  style.textContent = `
    :host {
      --desk: #e6e7e3;
      --paper: #fbfbf8;
      --ink: #15181e;
      --muted: #646a74;
      --rule: #cfd1cc;
      --accent: #0b4f8a;
      --hl: #fbe9a6;
      --danger: #a3302a;
      --font-ui: system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      --reader-size: 15px;
      color-scheme: light;
      all: initial;
    }

    @media (prefers-color-scheme: dark) {
      :host {
        --desk: #0e1014;
        --paper: #171b22;
        --ink: #e9e7e1;
        --muted: #9aa1ad;
        --rule: #2c323c;
        --accent: #7db4e8;
        --hl: #4a4220;
        --danger: #e08b85;
        color-scheme: dark;
      }
    }

    *, *::before, *::after {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    .scrim {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.42);
      z-index: 2147483647;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
    }

    .modal {
      background: var(--paper);
      color: var(--ink);
      border: 1px solid var(--rule);
      border-radius: 10px;
      width: 100%;
      max-width: 720px;
      height: 80vh;
      max-height: 80vh;
      display: flex;
      flex-direction: column;
      box-shadow: 0 16px 36px rgba(0, 0, 0, 0.28);
      font-family: var(--font-ui);
      overflow: hidden;
    }

    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 16px;
      border-bottom: 1px solid var(--rule);
      background: var(--paper);
      flex: none;
      gap: 12px;
    }

    .title {
      font-size: 14px;
      font-weight: 600;
      color: var(--ink);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      flex: 1;
      min-width: 0;
      font-family: var(--font-ui);
    }

    .content-container {
      display: flex;
      flex: 1;
      min-height: 0;
      position: relative;
      background: var(--paper);
    }

    .page-down-wrapper {
      padding: 12px 0 12px 12px;
      display: flex;
      flex: none;
    }

    .page-down-btn {
      width: 32px;
      height: 100%;
      box-sizing: border-box;
      background: var(--paper);
      border: 1px solid var(--rule);
      border-radius: 8px;
      cursor: pointer;
      user-select: none;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      align-items: center;
      padding: 16px 0;
      color: var(--muted);
      transition: border-color 0.15s ease, color 0.15s ease, background-color 0.15s ease, transform 0.08s ease;
    }

    .page-down-btn:hover {
      border-color: var(--accent);
      color: var(--accent);
      background: var(--desk);
    }

    .page-down-btn:active {
      transform: scale(0.97);
      background: var(--rule);
    }

    .btn-arrow {
      font-size: 15px;
      line-height: 1;
      font-weight: 700;
      pointer-events: none;
    }

    .body {
      flex: 1;
      min-height: 0;
      padding: 18px 22px;
      background: var(--paper);
      color: var(--ink);
      overflow-y: auto;
      font-size: var(--reader-size, 15px);
      line-height: 1.75;
      font-family: var(--font-ui);
      user-select: text;
    }

    .loading-notice {
      color: var(--muted);
      font-size: 14px;
      font-style: italic;
    }

    .paragraph {
      margin-bottom: 16px;
    }

    .paragraph:last-child {
      margin-bottom: 0;
    }

    .heading {
      font-weight: 600;
      color: var(--ink);
      margin: 18px 0 8px;
    }
    .heading.h2 { font-size: calc(var(--reader-size, 15px) * 1.3); }
    .heading.h3 { font-size: calc(var(--reader-size, 15px) * 1.15); }
    .heading.h4 { font-size: var(--reader-size, 15px); }

    .sentence {
      border-radius: 4px;
      padding: 1px 3px;
      margin: 0 1px;
      cursor: pointer;
      transition: background-color 0.12s ease;
    }

    .sentence:hover {
      background: var(--desk);
    }

    .sentence.active {
      background: var(--hl);
      color: var(--ink);
      box-shadow: 0 0 0 1px var(--rule);
    }

    .footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 10px 16px;
      border-top: 1px solid var(--rule);
      background: var(--paper);
      flex: none;
      font-family: var(--font-ui);
      gap: 12px;
    }

    .progress-info {
      font-size: 12px;
      color: var(--muted);
      font-family: var(--font-ui);
      user-select: none;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .footer-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-shrink: 0;
    }

    .btn {
      font: 500 13px var(--font-ui);
      color: var(--ink);
      background: var(--paper);
      border: 1px solid var(--rule);
      border-radius: 7px;
      padding: 7px 11px;
      cursor: pointer;
      white-space: nowrap;
      line-height: normal;
      user-select: none;
      transition: border-color 0.12s ease, color 0.12s ease;
    }

    .btn:hover:not(:disabled) {
      border-color: var(--accent);
      color: var(--accent);
    }

    .btn:disabled {
      opacity: 0.45;
      cursor: default;
    }

    .btn.accent {
      background: var(--accent);
      border-color: var(--accent);
      color: var(--paper);
      font-weight: 600;
    }

    .btn.accent:hover:not(:disabled) {
      color: var(--paper);
      filter: brightness(1.08);
    }

    .btn.ghost {
      border-color: transparent;
      background: transparent;
    }

    .btn.ghost:hover:not(:disabled) {
      background: var(--desk);
      color: var(--ink);
      border-color: transparent;
    }

    .close-icon-btn {
      font-size: 15px;
      line-height: 1;
      padding: 4px 8px;
      border-radius: 6px;
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }

    .video-time {
      font-size: 12px;
      font-weight: 600;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-variant-numeric: tabular-nums;
      color: var(--ink);
      background: var(--desk);
      border: 1px solid var(--rule);
      border-radius: 6px;
      padding: 4px 8px;
      white-space: nowrap;
      user-select: none;
    }

    .video-go-btn,
    .video-play-btn {
      font-size: 12px;
      font-weight: 600;
      padding: 4px 9px;
      border-radius: 6px;
    }

    .video-play-btn {
      margin-right: 4px;
    }

    .video-play-btn.playing {
      border-color: var(--accent);
      color: var(--accent);
    }

    .font-btn {
      font-size: 12px;
      font-weight: 600;
      padding: 4px 7px;
      border-radius: 6px;
      letter-spacing: -0.5px;
    }

    .speed-btn {
      font-variant-numeric: tabular-nums;
      min-width: 42px;
      text-align: center;
    }

    .toast {
      position: fixed;
      left: 50%;
      transform: translateX(-50%);
      bottom: 96px;
      z-index: 60;
      background: var(--ink);
      color: var(--paper);
      font: 500 13px var(--font-ui);
      padding: 9px 16px;
      border-radius: 999px;
      box-shadow: 0 10px 30px -10px rgba(0, 0, 0, 0.6);
      pointer-events: none;
      opacity: 0;
      transition: opacity 0.15s ease-in-out;
      user-select: none;
    }

    .toast.visible {
      opacity: 1;
    }
  `;

  // Scrim & Modal
  const scrim = document.createElement('div');
  scrim.className = 'scrim';

  const modal = document.createElement('div');
  modal.className = 'modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');

  // Header
  const header = document.createElement('div');
  header.className = 'header';

  const titleEl = document.createElement('span');
  titleEl.className = 'title';
  titleEl.textContent = pageTitle();

  const headerActions = document.createElement('div');
  headerActions.className = 'header-actions';

  let videoTimeEl = null;
  let videoGoBtn = null;
  let videoPlayBtn = null;
  if (isYouTube) {
    videoTimeEl = document.createElement('span');
    videoTimeEl.className = 'video-time';
    videoTimeEl.textContent = '--:--';
    videoTimeEl.title = 'Video playback time';

    videoGoBtn = document.createElement('button');
    videoGoBtn.className = 'btn video-go-btn';
    videoGoBtn.setAttribute('aria-label', 'Scroll to playback time');
    videoGoBtn.title = 'Scroll transcript to current video playback time';
    videoGoBtn.textContent = 'Go';
    videoGoBtn.disabled = true;
    videoGoBtn.addEventListener('mousedown', (e) => e.preventDefault());
    videoGoBtn.addEventListener('click', scrollToPlayback);

    videoPlayBtn = document.createElement('button');
    videoPlayBtn.className = 'btn video-play-btn';
    videoPlayBtn.setAttribute('aria-label', 'Play video');
    videoPlayBtn.title = 'Play or pause video without closing reader';
    videoPlayBtn.textContent = String.fromCharCode(0x25B6) + ' Play';
    videoPlayBtn.addEventListener('mousedown', (e) => e.preventDefault());
    videoPlayBtn.addEventListener('click', () => {
      const v = getVideo();
      if (!v) {
        showToast('No video found');
        return;
      }
      if (v.paused || v.ended) {
        v.play().then(syncVideoControls).catch(() => {});
      } else {
        v.pause();
        syncVideoControls();
      }
    });

    headerActions.append(videoTimeEl, videoGoBtn, videoPlayBtn);
  }

  const fontDecBtn = document.createElement('button');
  fontDecBtn.className = 'btn ghost font-btn';
  fontDecBtn.setAttribute('aria-label', 'Decrease font size');
  fontDecBtn.title = 'Decrease font size (A−)';
  fontDecBtn.textContent = 'A−';

  const fontIncBtn = document.createElement('button');
  fontIncBtn.className = 'btn ghost font-btn';
  fontIncBtn.setAttribute('aria-label', 'Increase font size');
  fontIncBtn.title = 'Increase font size (A+)';
  fontIncBtn.textContent = 'A+';

  const closeIconBtn = document.createElement('button');
  closeIconBtn.className = 'btn ghost close-icon-btn';
  closeIconBtn.setAttribute('aria-label', 'Close');
  closeIconBtn.textContent = '✕';

  headerActions.append(fontDecBtn, fontIncBtn, closeIconBtn);
  header.append(titleEl, headerActions);

  // Content area with left page-down button
  const contentContainer = document.createElement('div');
  contentContainer.className = 'content-container';

  const pageDownWrapper = document.createElement('div');
  pageDownWrapper.className = 'page-down-wrapper';

  const pageDownBtn = document.createElement('button');
  pageDownBtn.className = 'page-down-btn';
  pageDownBtn.setAttribute('aria-label', 'Page down');
  pageDownBtn.title = 'Click to page down';

  const arrowTop = document.createElement('span');
  arrowTop.className = 'btn-arrow';
  arrowTop.textContent = '↓';

  const arrowMid = document.createElement('span');
  arrowMid.className = 'btn-arrow';
  arrowMid.textContent = '↓';

  const arrowBot = document.createElement('span');
  arrowBot.className = 'btn-arrow';
  arrowBot.textContent = '↓';

  pageDownBtn.append(arrowTop, arrowMid, arrowBot);

  pageDownBtn.addEventListener('mousedown', (e) => {
    e.preventDefault();
  });
  pageDownBtn.addEventListener('click', (e) => {
    e.preventDefault();
    body.scrollBy({
      top: Math.round(body.clientHeight * 0.85),
      behavior: 'smooth',
    });
  });

  pageDownWrapper.appendChild(pageDownBtn);

  // Body container
  const body = document.createElement('div');
  body.className = 'body';

  const loadingNotice = document.createElement('div');
  loadingNotice.className = 'loading-notice';
  loadingNotice.textContent = 'Scraping page content...';
  body.appendChild(loadingNotice);

  contentContainer.append(pageDownWrapper, body);

  // Footer
  const footer = document.createElement('div');
  footer.className = 'footer';

  const progressInfo = document.createElement('span');
  progressInfo.className = 'progress-info';
  progressInfo.textContent = '0 words';

  const actions = document.createElement('div');
  actions.className = 'footer-actions';

  const speedBtn = document.createElement('button');
  speedBtn.className = 'btn ghost speed-btn';
  speedBtn.textContent = '1x';
  speedBtn.title = 'Playback speed';

  const playBtn = document.createElement('button');
  playBtn.className = 'btn accent play-btn';
  playBtn.textContent = '▶ Play';
  playBtn.disabled = true;

  const closeBtn = document.createElement('button');
  closeBtn.className = 'btn ghost';
  closeBtn.textContent = 'Close';

  actions.append(speedBtn, playBtn, closeBtn);
  footer.append(progressInfo, actions);

  // Toast
  const toast = document.createElement('div');
  toast.className = 'toast';

  modal.append(header, contentContainer, footer);
  scrim.append(modal, toast);
  shadow.append(style, scrim);

  // ---------- Font Size Controls & Persistence ----------

  const MIN_FONT_SIZE = 12;
  const MAX_FONT_SIZE = 28;
  let currentFontSize = window.__pageReaderFontSize || 15;

  function applyFontSize(size, notify = false) {
    currentFontSize = Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, size));
    modal.style.setProperty('--reader-size', currentFontSize + 'px');
    fontDecBtn.disabled = currentFontSize <= MIN_FONT_SIZE;
    fontIncBtn.disabled = currentFontSize >= MAX_FONT_SIZE;

    // Persist globally across all websites
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ pageReaderFontSize: currentFontSize });
    }
    try {
      localStorage.setItem('page_reader_font_size', String(currentFontSize));
    } catch (e) {}

    if (notify) {
      showToast(`Font size: ${currentFontSize}px`);
    }
  }

  fontDecBtn.onclick = () => applyFontSize(currentFontSize - 1, true);
  fontIncBtn.onclick = () => applyFontSize(currentFontSize + 1, true);

  // Initialize saved font size
  applyFontSize(currentFontSize, false);

  // ---------- TTS State & Playback Engine ----------

  const SPEEDS = [1.0, 1.25, 1.5, 2.0];
  let playbackSpeed = 1.0;
  let allSentences = []; // [{ text, el, index }]
  let currentIndex = -1;
  let isPlaying = false;
  let totalWordCount = 0;

  let toastTimer = null;
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('visible');
    }, 1800);
  }

  function updateFooterProgress() {
    const wordStr = formatWords(totalWordCount);
    if (!allSentences.length) {
      progressInfo.textContent = wordStr;
      return;
    }
    const currentNum = currentIndex >= 0 ? currentIndex + 1 : 1;
    progressInfo.textContent = `${wordStr} · Sentence ${currentNum} of ${allSentences.length}`;
  }

  function highlightSentence(index, block = 'nearest', behavior = 'smooth') {
    shadow.querySelectorAll('.sentence.active').forEach((el) => el.classList.remove('active'));
    const item = allSentences[index];
    if (item && item.el) {
      item.el.classList.add('active');
      item.el.scrollIntoView({ behavior, block });
    }
  }

  function stopSpeech() {
    isPlaying = false;
    window.speechSynthesis.cancel();
    playBtn.textContent = '▶ Play';
  }

  function speakSentence(index) {
    if (index < 0 || index >= allSentences.length) {
      stopSpeech();
      return;
    }

    if (isYouTube) {
      playVideoFrom(index);
      return;
    }

    currentIndex = index;
    saveProgress(index);
    highlightSentence(index);
    updateFooterProgress();

    window.speechSynthesis.cancel();

    const textToSpeak = allSentences[index].text;
    // Skip reading anything inside brackets [ ... ] (e.g. YouTube timestamps [0:04:29], [Music], etc.)
    const cleanText = textToSpeak.replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim();

    if (!cleanText) {
      if (isPlaying) {
        if (currentIndex + 1 < allSentences.length) {
          speakSentence(currentIndex + 1);
        } else {
          stopSpeech();
          showToast('Finished reading');
        }
      }
      return;
    }

    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.rate = playbackSpeed;

    utterance.onend = () => {
      if (!isPlaying || currentIndex !== index) return;
      if (currentIndex + 1 < allSentences.length) {
        speakSentence(currentIndex + 1);
      } else {
        stopSpeech();
        showToast('Finished reading');
      }
    };

    utterance.onerror = (e) => {
      if (e.error !== 'canceled' && e.error !== 'interrupted') {
        if (isPlaying && currentIndex === index) {
          speakSentence(currentIndex + 1);
        }
      }
    };

    isPlaying = true;
    playBtn.textContent = '⏸ Pause';
    window.speechSynthesis.speak(utterance);
  }

  function togglePlayPause() {
    if (!allSentences.length) return;
    if (isPlaying) {
      stopSpeech();
    } else {
      if (currentIndex < 0 || currentIndex >= allSentences.length) {
        currentIndex = 0;
      }
      speakSentence(currentIndex);
    }
  }

  // ---------- YouTube: jump the video to the picked sentence ----------

  let boundVideo = null;
  let videoSyncTimer = null;

  function unbindVideoEvents() {
    if (!boundVideo) return;
    ['play', 'pause', 'ended', 'timeupdate', 'seeked'].forEach((ev) => {
      boundVideo.removeEventListener(ev, syncVideoControls);
    });
    boundVideo = null;
  }

  function syncVideoControls() {
    if (!isYouTube || !videoTimeEl || !videoPlayBtn) return;
    const v = getVideo();
    if (v !== boundVideo) {
      unbindVideoEvents();
      if (v) {
        boundVideo = v;
        ['play', 'pause', 'ended', 'timeupdate', 'seeked'].forEach((ev) => {
          boundVideo.addEventListener(ev, syncVideoControls);
        });
      }
    }
    const hasTimestamps = allSentences.some((s) => s.start != null);
    if (videoGoBtn) {
      videoGoBtn.disabled = !v || !hasTimestamps;
    }
    if (!v) {
      videoTimeEl.textContent = '--:--';
      videoTimeEl.title = 'No video found';
      videoPlayBtn.textContent = String.fromCharCode(0x25B6) + ' Play';
      videoPlayBtn.classList.remove('playing');
      videoPlayBtn.disabled = true;
      return;
    }
    videoPlayBtn.disabled = false;
    videoTimeEl.textContent = fmtTime(v.currentTime);
    videoTimeEl.title = isFinite(v.duration)
      ? `${fmtTime(v.currentTime)} / ${fmtTime(v.duration)}`
      : 'Video playback time';
    const playing = !v.paused && !v.ended;
    videoPlayBtn.textContent = playing ? String.fromCharCode(0x23F8) + ' Pause' : String.fromCharCode(0x25B6) + ' Play';
    videoPlayBtn.setAttribute('aria-label', playing ? 'Pause video' : 'Play video');
    videoPlayBtn.title = playing
      ? 'Pause video without closing reader'
      : 'Play video without closing reader';
    videoPlayBtn.classList.toggle('playing', playing);
  }

  function scrollToPlayback() {
    const video = getVideo();
    if (!video) {
      showToast('No video found');
      return;
    }
    if (!allSentences.length) return;

    let now = null;
    allSentences.forEach((s) => {
      if (s.start != null && s.start <= video.currentTime) now = s.start;
    });
    const targetIndex = now !== null
      ? allSentences.findIndex((s) => s.start === now)
      : allSentences.findIndex((s) => s.start != null);

    if (targetIndex === -1) {
      showToast('No timestamped transcript found');
      return;
    }

    currentIndex = targetIndex;
    highlightSentence(targetIndex, 'center', 'smooth');
    updateFooterProgress();
  }

  if (isYouTube) {
    syncVideoControls();
    videoSyncTimer = setInterval(syncVideoControls, 500);
  }

  // Seconds from a leading [H:MM:SS] stamp (as written by youtube()), else null.
  function blockStart(block) {
    const m = block.match(/^\[(\d+):(\d{2}):(\d{2})\]/);
    return m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : null;
  }

  // On YouTube nothing is read aloud: jump and play the video from
  // the picked sentence (or the next stamped one, e.g. Play on the URL line)
  // while keeping the reader modal open.
  function playVideoFrom(index) {
    const item = allSentences.slice(index).find((s) => s.start != null);
    const video = getVideo();
    if (!item || !video) {
      showToast('No video position found');
      return;
    }
    currentIndex = item.index;
    saveProgress(item.index);
    highlightSentence(item.index);
    updateFooterProgress();
    video.currentTime = item.start;
    video.play().then(syncVideoControls).catch(() => {});
    syncVideoControls();
  }

  function handleSentenceClick(index) {
    if (isPlaying && currentIndex === index) {
      stopSpeech();
      showToast('Paused');
    } else {
      speakSentence(index);
    }
  }

  playBtn.onclick = togglePlayPause;

  // Speed toggle
  speedBtn.onclick = () => {
    const nextIdx = (SPEEDS.indexOf(playbackSpeed) + 1) % SPEEDS.length;
    playbackSpeed = SPEEDS[nextIdx];
    speedBtn.textContent = playbackSpeed + 'x';
    if (isPlaying && currentIndex >= 0) {
      speakSentence(currentIndex);
    }
  };

  // ---------- Render Content as Paragraphs & Sentence Spans ----------

  function renderArticle(rawText) {
    body.innerHTML = '';
    allSentences = [];
    totalWordCount = calcWordCount(rawText);

    // Keep bracketed timestamps/labels attached to their following sentence rather than breaking on a newline
    const normalizedText = (rawText || '').replace(/(\[[^\]]*\])\s*\n+/g, '$1 ');
    const blocks = normalizedText.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
    let sentenceCounter = 0;

    blocks.forEach((block) => {
      // Check for markdown headings
      const hMatch = block.match(/^(#{2,4})\s+(.+)$/);
      if (hMatch) {
        const level = hMatch[1].length;
        const headingEl = document.createElement('div');
        headingEl.className = 'heading h' + level;
        const cleanTitle = hMatch[2].trim();
        const sentences = splitIntoSentences(cleanTitle);
        sentences.forEach((sText) => {
          const span = document.createElement('span');
          span.className = 'sentence';
          span.textContent = sText + ' ';
          const sIdx = sentenceCounter++;
          allSentences.push({ text: sText, el: span, index: sIdx });
          span.addEventListener('click', () => handleSentenceClick(sIdx));
          span.addEventListener('contextmenu', (e) => {
            e.preventDefault();
            if (isPlaying && currentIndex === sIdx) {
              stopSpeech();
              showToast('Paused');
            } else {
              speakSentence(sIdx);
              if (!isYouTube) showToast(`Speaking from sentence ${sIdx + 1}`);
            }
          });
          headingEl.appendChild(span);
        });
        body.appendChild(headingEl);
        return;
      }

      // Normal paragraph or list item
      const start = blockStart(block); // shared by every sentence in the block
      const p = document.createElement('p');
      p.className = 'paragraph';
      const cleanBlock = block.replace(/^[-*]\s+/, '');
      const sentences = splitIntoSentences(cleanBlock);
      sentences.forEach((sText) => {
        const span = document.createElement('span');
        span.className = 'sentence';
        span.textContent = sText + ' ';
        const sIdx = sentenceCounter++;
        allSentences.push({ text: sText, el: span, index: sIdx, start });
        span.addEventListener('click', () => handleSentenceClick(sIdx));
        span.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          if (isPlaying && currentIndex === sIdx) {
            stopSpeech();
            showToast('Paused');
          } else {
            speakSentence(sIdx);
            if (!isYouTube) showToast(`Speaking from sentence ${sIdx + 1}`);
          }
        });
        p.appendChild(span);
      });
      body.appendChild(p);
    });

    playBtn.disabled = allSentences.length === 0;
    if (isYouTube) syncVideoControls();

    // Handle cue position or start text from context menu
    // Compare without timestamps/labels: a selection from the transcript panel
    // carries its own "4:29" stamps and line breaks.
    const plain = (t) => t.toLowerCase()
      .replace(/\[[^\]]*\]/g, ' ')
      .replace(/^\s*(\d+:)?\d{1,2}:\d{2}\s*$/gm, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const targetText = plain(window.__pageReaderStartText || '');
    let cueIndex = 0;

    if (targetText && allSentences.length > 0) {
      const texts = allSentences.map((s) => plain(s.text));
      // Prefer a sentence holding the whole selection; else the first one the selection covers.
      let matchIdx = texts.findIndex((t) => t.includes(targetText));
      if (matchIdx === -1) matchIdx = texts.findIndex((t) => t && targetText.startsWith(t));
      if (matchIdx === -1) matchIdx = texts.findIndex((t) => t.length > 12 && targetText.includes(t));
      if (matchIdx !== -1) {
        cueIndex = matchIdx;
        speakSentence(cueIndex);
        return;
      }
    }

    // On YouTube, open at the line the video is on now, ahead of the saved position.
    const video = isYouTube && getVideo();
    if (video) {
      let now = null; // latest stamp at or before the video's time
      allSentences.forEach((s) => {
        if (s.start != null && s.start <= video.currentTime) now = s.start;
      });
      if (now !== null) {
        currentIndex = allSentences.findIndex((s) => s.start === now);
        highlightSentence(currentIndex, 'center', 'auto');
        updateFooterProgress();
        return;
      }
    }

    cueIndex = loadProgress(allSentences.length);
    currentIndex = cueIndex;
    if (cueIndex > 0) {
      highlightSentence(cueIndex);
      showToast(`Resumed at sentence ${cueIndex + 1}`);
    }
    updateFooterProgress();
  }

  // ---------- Dismissal & Cleanup ----------

  function teardown() {
    cancelled = true;
    stopSpeech();
    if (videoSyncTimer) {
      clearInterval(videoSyncTimer);
      videoSyncTimer = null;
    }
    unbindVideoEvents();
    document.removeEventListener('keydown', onKeyDown, true);
    if (toastTimer) clearTimeout(toastTimer);
    host.remove();
    if (window.__pageReader && window.__pageReader.teardown === teardown) {
      window.__pageReader = null;
    }
  }

  function onKeyDown(e) {
    if (e.key === 'Escape') {
      e.stopPropagation();
      teardown();
      return;
    }
    // Space toggles Play/Pause
    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault();
      e.stopPropagation();
      togglePlayPause();
    }
  }

  closeIconBtn.onclick = teardown;
  closeBtn.onclick = teardown;
  scrim.addEventListener('click', (e) => {
    if (e.target === scrim) teardown();
  });
  document.addEventListener('keydown', onKeyDown, true);

  // Mount to DOM
  (document.body || document.documentElement).appendChild(host);
  window.__pageReader = { teardown };

  // Run scraper and populate modal
  runScrape().then(
    (res) => {
      if (cancelled) return;
      if (res.title) titleEl.textContent = res.title;
      renderArticle(res.body || '');
    },
    (err) => {
      if (cancelled) return;
      body.innerHTML = '';
      const errEl = document.createElement('div');
      errEl.style.color = 'var(--danger)';
      errEl.textContent = 'Failed to scrape: ' + err.message;
      body.appendChild(errEl);
    }
  );
})();
