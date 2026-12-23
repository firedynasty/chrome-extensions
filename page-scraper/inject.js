(function () {
  'use strict';

  // Version-stamped singleton: triggering again while the panel is open closes it;
  // a stale copy from an older version is torn down and replaced.
  const VERSION = 2;
  const OVERLAY_ID = '__scr-overlay';

  const prev = window.__scr;
  if (prev) {
    prev.teardown();
    window.__scr = null;
    if (prev.version === VERSION) return; // toggled off
  }

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  let cancelled = false;

  // ---------- Adapters: each returns { body, summary }, x() also returns print data ----------

  // x(): X / Twitter: expand and collect tweets while scrolling to the end of the author's thread,
  // label main / thread reply / comment. Also returns `print` data for the Print button.
  async function x() {
    const MIN_SCROLLS = 5;   // keep going at least this far, so some comments are collected
    const MAX_SCROLLS = 150; // safety cap
    const tweets = [];       // page order; X drops off-screen tweets, so records accumulate here
    const byId = new Map();
    const startUrl = location.href;
    const focalId = (location.pathname.match(/\/status\/(\d+)/) || [])[1];

    // Elements inside a quoted tweet (a div[role="link"] card) belong to someone else.
    const own = (article, sel) => Array.from(article.querySelectorAll(sel)).filter((e) => !e.closest('div[role="link"]'));

    // Tweet text as segments: plain strings, plus { text, href } for links. Emoji are <img alt>.
    function segments(el) {
      const out = [];
      (function walk(n) {
        if (n.nodeType === 3) out.push(n.nodeValue);
        else if (n.nodeName === 'IMG') out.push(n.alt || '');
        else if (n.nodeName === 'A') out.push({ text: n.textContent, href: n.href });
        else n.childNodes.forEach(walk);
      })(el);
      return out;
    }
    const plain = (segs) => segs.map((g) => (typeof g === 'string' ? g : g.text)).join('').trim();

    function addMedia(rec, src) {
      let u;
      try { u = new URL(src); } catch (e) { return; }
      if (u.host !== 'pbs.twimg.com') return;
      const video = /video_thumb/.test(u.pathname);
      if (!video && u.pathname.indexOf('/media/') !== 0) return;
      if (u.searchParams.has('name')) u.searchParams.set('name', 'large');
      if (!rec.media.some((m) => m.key === u.pathname)) rec.media.push({ key: u.pathname, src: u.href, video });
    }

    // Merge what is currently rendered for one tweet into its record.
    function read(article, rec) {
      const textElem = own(article, '[data-testid="tweetText"]')[0];
      if (textElem) {
        const segs = segments(textElem);
        const text = plain(segs);
        if (text.length >= rec.text.length) { rec.text = text; rec.segments = segs; }
      }
      rec.truncated = own(article, '[data-testid="tweet-text-show-more-link"]').length > 0;
      own(article, '[data-testid="tweetPhoto"] img').forEach((i) => addMedia(rec, i.src));
      own(article, 'video').forEach((v) => addMedia(rec, v.poster));
      const photos = own(article, '[data-testid="tweetPhoto"]')
        .filter((p) => !p.parentElement.closest('[data-testid="tweetPhoto"]')).length;
      rec.expected = Math.max(rec.expected, photos);
      const card = own(article, '[data-testid="card.wrapper"] a[href]')[0];
      if (card) rec.card = card.href;
      if (article.querySelector('div[role="link"] [data-testid="User-Name"]')) rec.quotes = true;

      const g = article.querySelector('[role="group"]');
      if (g) rec.engagement = g.getAttribute('aria-label') || rec.engagement;
    }

    // "Show more" is a button that expands in place. (If X renders it as a link it would
    // navigate away, so leave it and let the tweet be marked as cut off.)
    async function expand(article) {
      const btn = own(article, 'button[data-testid="tweet-text-show-more-link"]')[0];
      if (!btn) return;
      btn.click();
      for (let i = 0; i < 20 && btn.isConnected; i++) await sleep(100);
    }

    async function collect() {
      let added = 0, after = -1;
      for (const article of Array.from(document.querySelectorAll('article[data-testid="tweet"]'))) {
        if (cancelled) break;
        const timeElem = article.querySelector('time');
        if (!timeElem) continue; // ads have no timestamp
        await expand(article);
        if (!article.isConnected) continue;
        const a = timeElem.closest('a');
        const link = a ? a.href : '';
        const id = (link.match(/\/status\/(\d+)/) || [])[1] || link || article.textContent.slice(0, 80);
        let rec = byId.get(id);
        if (!rec) {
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
          rec = {
            id, link, author, handle, text: '', segments: [], media: [], expected: 0, engagement: '',
            timestamp: timeElem.getAttribute('datetime') || timeElem.textContent.trim(),
          };
          byId.set(id, rec);
          tweets.splice(after < 0 ? tweets.length : after + 1, 0, rec);
          added++;
        }
        read(article, rec);
        after = tweets.indexOf(rec);
      }
      return added;
    }

    // The thread is the unbroken run of the author's tweets around the tweet in the URL.
    // The author's later answers to commenters are not part of it.
    function findThread() {
      if (!tweets.length) return { list: [], ended: false };
      let at = tweets.findIndex((t) => t.id === focalId);
      if (at < 0) at = 0;
      const h = tweets[at].handle.toLowerCase();
      const same = (t) => t.handle.toLowerCase() === h;
      let from = at, to = at + 1;
      while (from > 0 && same(tweets[from - 1])) from--;
      while (to < tweets.length && same(tweets[to])) to++;
      return { list: tweets.slice(from, to), ended: to < tweets.length };
    }

    window.scrollTo(0, 0);
    await sleep(800);
    await collect();
    let idle = 0, complete = false;
    for (let s = 0; s < MAX_SCROLLS && !cancelled; s++) {
      if (s >= MIN_SCROLLS && findThread().ended) { complete = true; break; }
      const before = window.scrollY;
      window.scrollBy(0, Math.round(window.innerHeight * 0.75));
      await sleep(900);
      const added = await collect();
      idle = !added && Math.abs(window.scrollY - before) < 5 ? idle + 1 : 0;
      if (idle >= 4) { // bottom of the page, after giving lazy loading time
        const failed = Array.from(document.querySelectorAll('[data-testid="cellInnerDiv"] button'))
          .some((b) => b.textContent.trim() === 'Retry');
        complete = !failed;
        break;
      }
    }
    const thread = findThread();
    complete = complete || thread.ended;

    const kept = tweets.filter((t) => t.text || t.media.length);
    if (!kept.length) throw new Error('No tweets found. Try again on a tweet page.');
    const inThread = new Set(thread.list);
    const main = thread.list[0];

    let replyN = 0, commentN = 0;
    let out = 'TWITTER THREAD SCRAPE\nURL: ' + startUrl + '\nScraped: ' + new Date().toISOString() + '\n' + '='.repeat(70) + '\n\n';
    kept.forEach((tw) => {
      if (tw === main) out += 'MAIN TWEET\n';
      else if (inThread.has(tw)) { replyN++; out += '\nTHREAD REPLY #' + replyN + '\n'; }
      else { commentN++; out += '\nCOMMENT #' + commentN + (tw.handle === main.handle ? ' (author)\n' : ' (other user)\n'); }
      out += 'Author: ' + tw.author + ' ' + tw.handle + '\nTime: ' + tw.timestamp + '\n';
      if (tw.engagement) out += 'Engagement: ' + tw.engagement + '\n';
      out += '\n' + (tw.text || '(no text)') + '\n';
      if (tw.truncated) out += '[CUT OFF: full text not captured, see ' + tw.link + ']\n';
      out += '-'.repeat(70) + '\n';
    });
    out += '\nTotal: 1 main tweet + ' + replyN + ' thread replies + ' + commentN + ' comments\n';

    const warnings = [];
    if (!complete) warnings.push('The end of the thread was not reached; later replies may be missing.');
    const cut = thread.list.filter((t) => t.truncated).length;
    if (cut) warnings.push(cut + ' thread tweet(s) are cut off.');
    const lost = thread.list.filter((t) => t.media.length < t.expected).length;
    if (lost) warnings.push(lost + ' thread tweet(s) are missing images.');

    return {
      body: out,
      summary: kept.length + ' tweets (1 main + ' + replyN + ' thread replies + ' + commentN + ' comments)'
        + (warnings.length ? '. WARNING: ' + warnings.join(' ') : ''),
      print: { tweets: thread.list.filter((t) => t.text || t.media.length), warnings, url: main.link || startUrl },
    };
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

  // ---------- Print view (x() only) ----------

  const PRINT_CSS = [
    '@page { size: letter; margin: 0.6in; }',
    'body { margin: 0 auto; max-width: 7.3in; font: 11.5pt/1.45 -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; color: #111; background: #fff; }',
    'h1 { font-size: 15pt; margin: 0 0 2pt; }',
    '.meta, .note, figcaption { font-size: 9pt; color: #555; overflow-wrap: anywhere; }',
    'section { break-inside: avoid; border-top: 1px solid #ccc; padding: 10pt 0; }',
    '.text { white-space: pre-wrap; overflow-wrap: anywhere; margin-top: 4pt; }',
    'figure { break-inside: avoid; margin: 8pt 0 0; }',
    'img { display: block; max-width: 100%; max-height: 6.5in; border: 1px solid #ddd; }',
    '.warn { font-weight: bold; color: #a00; }',
    'a { color: #0b62a8; text-decoration: none; }',
  ].join('\n');

  // Opens the thread as a plain page and shows the print dialog once its images have loaded.
  // Must be called from a click so the new window is not blocked.
  function printThread(data) {
    const w = window.open('', '_blank');
    if (!w) { status.textContent = 'Chrome blocked the print window. Allow pop-ups for this site and try again.'; return; }
    const doc = w.document;
    const el = (parent, tag, text, cls) => {
      const e = doc.createElement(tag);
      if (text) e.textContent = text;
      if (cls) e.className = cls;
      parent.appendChild(e);
      return e;
    };
    const linkTo = (parent, href, text) => { el(parent, 'a', text || href).href = href; };
    const when = (ts) => { const d = new Date(ts); return isNaN(d) ? ts : d.toLocaleString(); };

    const first = data.tweets[0];
    doc.title = 'Thread by ' + first.handle + ' - ' + first.id;
    el(doc.head, 'style', PRINT_CSS);
    el(doc.body, 'h1', first.author + ' ' + first.handle);
    linkTo(el(doc.body, 'div', '', 'meta'), data.url);
    data.warnings.forEach((t) => el(doc.body, 'p', 'WARNING: ' + t, 'warn'));

    const loading = [];
    data.tweets.forEach((tw, i) => {
      const sec = el(doc.body, 'section');
      el(sec, 'div', (i + 1) + ' of ' + data.tweets.length + ' - ' + when(tw.timestamp), 'meta');
      const text = el(sec, 'div', '', 'text');
      tw.segments.forEach((g) => {
        if (typeof g === 'string') text.appendChild(doc.createTextNode(g));
        else linkTo(text, g.href, g.text);
      });
      if (tw.truncated) linkTo(el(sec, 'div', 'CUT OFF: full text not captured. ', 'warn'), tw.link);
      tw.media.forEach((m) => {
        const fig = el(sec, 'figure');
        const img = el(fig, 'img');
        loading.push(new Promise((done) => {
          img.onload = done;
          img.onerror = () => { el(fig, 'div', 'Image failed to load: ' + m.src, 'warn'); img.remove(); done(); };
        }));
        img.src = m.src;
        if (m.video) linkTo(el(fig, 'figcaption', 'Video (still frame): '), tw.link);
      });
      if (tw.media.length < tw.expected) linkTo(el(sec, 'div', 'Some images were not captured. ', 'warn'), tw.link);
      if (tw.card) linkTo(el(sec, 'div', 'Link: ', 'note'), tw.card);
      if (tw.quotes) linkTo(el(sec, 'div', 'Quotes another tweet, see: ', 'note'), tw.link);
    });

    Promise.race([Promise.all(loading), sleep(15000)]).then(() => {
      if (w.closed) return;
      w.focus();
      w.print();
    });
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
  const printBtn = document.createElement('button');
  printBtn.textContent = 'Print';
  printBtn.style.cssText = btnCss + 'background:#0f1419;color:#fff;display:none;';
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

  row.append(copyBtn, printBtn, closeBtn);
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
      if (res.print) {
        printBtn.style.display = '';
        printBtn.onclick = () => printThread(res.print);
      }
      copy(); // best effort; the button covers the case where the page blocks it
    },
    (err) => {
      if (cancelled) return;
      status.textContent = err.message;
    }
  );
})();
