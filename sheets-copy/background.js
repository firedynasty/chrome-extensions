// Toolbar click: export the visible sheet tab as CSV and put it on the clipboard
// as tab-separated text plus an HTML table.

function exportUrl(tabUrl) {
  const url = new URL(tabUrl);
  if (url.hostname !== 'docs.google.com') return null;
  // Keeps the /u/N account prefix. Published sheets (/d/e/...) are not supported.
  const m = url.pathname.match(/^\/spreadsheets(\/u\/\d+)?\/d\/(?!e\/)([\w-]+)/);
  if (!m) return null;
  const gid = (url.hash + '&' + url.search).match(/[#?&]gid=(\d+)/);
  return 'https://docs.google.com/spreadsheets' + (m[1] || '') + '/d/' + m[2] +
    '/export?format=csv' + (gid ? '&gid=' + gid[1] : '');
}

function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c !== '"') cell += c;
      else if (text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = false;
    } else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function toTsv(rows) {
  return rows.map(r => r.map(v =>
    /[\t\r\n"]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v
  ).join('\t')).join('\n');
}

function toHtml(rows) {
  const esc = v => v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\r?\n/g, '<br>');
  return '<table>' + rows.map(r =>
    '<tr>' + r.map(v => '<td>' + esc(v) + '</td>').join('') + '</tr>'
  ).join('') + '</table>';
}

// Runs in the tab. Self-contained.
function copyInPage(text, html) {
  let done = false;
  const onCopy = e => {
    e.preventDefault();
    e.stopImmediatePropagation();
    e.clipboardData.setData('text/plain', text);
    e.clipboardData.setData('text/html', html);
    done = true;
  };
  window.addEventListener('copy', onCopy, true);
  document.execCommand('copy');
  window.removeEventListener('copy', onCopy, true);
  return done;
}

// Runs in the tab. Self-contained.
function toast(message, ok) {
  document.getElementById('__shc_toast')?.remove();
  const el = document.createElement('div');
  el.id = '__shc_toast';
  el.textContent = message;
  el.style.cssText = 'position:fixed;bottom:48px;right:24px;z-index:2147483647;' +
    'padding:10px 16px;border-radius:8px;font:14px system-ui,sans-serif;color:#fff;' +
    'box-shadow:0 4px 14px rgba(0,0,0,.3);background:' + (ok ? '#188038' : '#c5221f');
  document.body.appendChild(el);
  setTimeout(() => el.remove(), ok ? 2000 : 5000);
}

async function run(tabId, func, args) {
  const [res] = await chrome.scripting.executeScript({ target: { tabId }, func, args });
  return res?.result;
}

async function copySheet(tab) {
  const url = exportUrl(tab.url || '');
  if (!url) throw new Error('Open a Google Sheet first');
  const res = await fetch(url, { credentials: 'include' });
  if (!res.ok || !(res.headers.get('content-type') || '').includes('text/csv')) {
    throw new Error('Export failed (HTTP ' + res.status + '). Check sign-in and download access');
  }
  const rows = parseCsv(await res.text());
  if (!rows.length) throw new Error('This sheet tab is empty');
  if (!await run(tab.id, copyInPage, [toTsv(rows), toHtml(rows)])) {
    throw new Error('Clipboard write failed');
  }
  return rows.length;
}

chrome.action.onClicked.addListener(async tab => {
  let message, ok = true;
  try {
    const n = await copySheet(tab);
    message = 'Copied ' + n + (n === 1 ? ' row' : ' rows');
  } catch (err) {
    ok = false;
    message = err.message;
  }
  try {
    await run(tab.id, toast, [message, ok]);
  } catch {
    // Pages that refuse injection (chrome://) only get the badge.
  }
  await chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: ok ? '#188038' : '#c5221f' });
  await chrome.action.setBadgeText({ tabId: tab.id, text: ok ? 'OK' : '!' });
  setTimeout(() => chrome.action.setBadgeText({ tabId: tab.id, text: '' }), 2000);
});
