(function () {
  'use strict';

  // Version-stamped singleton: triggering again while the panel is open closes it;
  // a stale copy from an older version is torn down and replaced.
  const VERSION = 1;
  const OVERLAY_ID = '__scr-overlay';

  const prev = window.__scr;
  if (prev) {
    prev.teardown();
    window.__scr = null;
    if (prev.version === VERSION) return; // toggled off
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let cancelled = false;

  // ---------- Adapters: each returns { title, body, summary } ----------

  // x(): X / Twitter: scroll a few screens, collect tweets, label main / thread reply / comment.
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
    return { body: out, summary: tweets.length + ' tweets (1 main + ' + replyN + ' thread replies + ' + commentN + ' comments)' };
  }

  // Shared by wsj() and article(): title + URL, then blocks in `container` as markdown.
  function articleFrom(container, t) {
    const nodes = container.querySelectorAll('h2, h3, h4, p, li, blockquote, pre');
    const prefix = { h2: '## ', h3: '### ', h4: '#### ', li: '- ', blockquote: '> ' };
    const parts = [];
    nodes.forEach((e) => {
      if (e.closest('nav, aside, footer, form, [role="navigation"]')) return;
      // Skip wrappers whose text is already emitted by a nested block (li > p, blockquote > p).
      if (e.querySelector('p, li, pre')) return;
      const text = e.textContent.trim();
      if (!text || text === t) return;
      parts.push((prefix[e.tagName.toLowerCase()] || '') + text);
    });
    if (!parts.length) throw new Error('No article text found on this page.');
    return { body: t + '\n' + location.href + '\n\n' + parts.join('\n\n'), summary: 'Article: ' + parts.length + ' blocks' };
  }

  function pageTitle() {
    const h1 = document.querySelector('h1');
    return h1 && h1.textContent.trim() ? h1.textContent.trim() : document.title;
  }

  // wsj(): articles whose body is p[data-type="paragraph"]; container = common ancestor of those paragraphs.
  function wsj() {
    const ps = document.querySelectorAll('p[data-type="paragraph"]');
    if (!ps.length) throw new Error('No article paragraphs found (wsj() expects p[data-type="paragraph"]).');
    let c = ps[0];
    for (let i = 1; i < ps.length; i++) {
      while (c && !c.contains(ps[i])) c = c.parentElement;
    }
    return articleFrom(c || document.body, pageTitle());
  }

  // article(): generic fallback; <article>, <main>, or <body>.
  function article() {
    const c = document.querySelector('article, main, [role="main"]') || document.body;
    return articleFrom(c, pageTitle());
  }

  // youtube(): open transcript panel segments -> "[H:MM:SS]\ntext" blocks under the video URL.
  function youtube() {
    const toHMS = (ts) => {
      const p = ts.split(':').map(Number).reverse();
      return (p[2] || 0) + ':' + String(p[1] || 0).padStart(2, '0') + ':' + String(p[0] || 0).padStart(2, '0');
    };
    // Old layout first, then the view-model layout.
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
      out += '[' + toHMS(ts) + ']\n' + tx + '\n\n';
      n++;
    });
    if (!n) throw new Error('Transcript segments found but empty.');
    return { body: out.trim(), summary: 'Transcript: ' + n + ' segments' };
  }

  // devto(): article markdown (with frontmatter) from the dev.to API, same source as the scraper/ extension.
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
    return { body: frontmatter + (data.body_markdown || ''), summary: 'dev.to article: ' + data.title };
  }

  // ---------- Dispatch: distinguish.txt (URL pattern -> helper) ----------

  // Helper names usable in distinguish.txt.
  const HELPERS = { x, wsj, youtube, devto, article };
  const DEFAULT_HELPER = 'article';

  // Lines look like:  "*wsj*" : "use helper function wsj()"   (# comments and blanks ignored)
  // First matching line wins. `*` matches any characters; matching is case-insensitive on the full URL.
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

  // ---------- Overlay ----------

  const overlay = document.createElement('div');
  overlay.id = OVERLAY_ID;
  overlay.style.cssText = 'position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.7);z-index:2147483647;display:flex;align-items:center;justify-content:center;';
  const box = document.createElement('div');
  box.style.cssText = 'background:#fff;border-radius:8px;padding:16px;width:80%;max-width:700px;display:flex;flex-direction:column;gap:10px;font-family:sans-serif;';
  const status = document.createElement('div');
  status.textContent = 'Scraping...';
  status.style.cssText = 'font-size:14px;color:#333;';
  const ta = document.createElement('textarea');
  ta.style.cssText = 'width:100%;height:50vh;font-family:monospace;font-size:12px;white-space:pre;box-sizing:border-box;color:#111;background:#fff;';
  ta.readOnly = true;
  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:8px;';
  const btnCss = 'padding:8px 16px;font-size:14px;cursor:pointer;border:none;border-radius:6px;';
  const copyBtn = document.createElement('button');
  copyBtn.textContent = 'Copy to clipboard';
  copyBtn.style.cssText = btnCss + 'background:#1d9bf0;color:#fff;';
  const closeBtn = document.createElement('button');
  closeBtn.textContent = 'Close';
  closeBtn.style.cssText = btnCss + 'background:#eee;color:#333;';

  function copy() {
    ta.focus();
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) { /* fall through */ }
    if (ok) { copyBtn.textContent = 'Copied!'; return; }
    navigator.clipboard.writeText(ta.value).then(
      () => { copyBtn.textContent = 'Copied!'; },
      () => { copyBtn.textContent = 'Press Ctrl/Cmd+C manually'; }
    );
  }
  copyBtn.onclick = copy;

  function onKey(e) { if (e.key === 'Escape') teardown(); }
  function teardown() {
    cancelled = true;
    document.removeEventListener('keydown', onKey, true);
    overlay.remove();
  }
  closeBtn.onclick = teardown;
  document.addEventListener('keydown', onKey, true);

  row.append(copyBtn, closeBtn);
  box.append(status, ta, row);
  overlay.appendChild(box);
  (document.body || document.documentElement).appendChild(overlay);

  window.__scr = { version: VERSION, teardown };

  runScrape().then(
    (res) => {
      if (cancelled) return;
      ta.value = res.body;
      status.textContent = 'Scraped ' + res.summary;
      console.log(res.body);
      ta.readOnly = false;
      copy(); // best effort; the button covers the case where the page blocks it
    },
    (err) => {
      if (cancelled) return;
      status.textContent = err.message;
    }
  );
})();
