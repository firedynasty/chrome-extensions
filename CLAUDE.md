# CLAUDE.md

## Project Overview

This repo is a collection of Chrome extensions (Manifest V3) that repurpose functionality from existing personal projects into standalone browser extensions usable on any webpage.

## Origin

Code is adapted from:
- **vercel_youtube** (`vercel-youtubeviewer.vercel.app`) — audio visualizer overlay, paste-media Toggle modal (`pmEntries` localStorage format), Loop Mix segment looper modal (`mix_mp3.py` parsing semantics + boundary noise)
- **js-audio-visualizer** — Nick Jones' audio visualizer (MIT, https://codepen.io/nfj525/pen/rVBaab)

## Extensions

### yt-transcript-extension
Audio visualizer overlay that captures tab audio via `getDisplayMedia` and renders frequency bars on any page. Same visualization as the one built into the YouTube Viewer.

### dark-mode-toggle
Per-page dark mode using CSS `filter: invert(1) hue-rotate(180deg)` with brightness/contrast sliders. Images/videos/iframes are re-inverted to look normal.

### modal-to-localstorage (YouTube Links)
Side panel overlay to manage YouTube video links. Reads/writes the same `pmEntries` localStorage key (`{ videoId, title, url }` format) as the YouTube Viewer's Toggle modal. Supports inline title editing, copy, delete, clipboard paste, and `URL(title)` / `URL, title` input parsing.

### looper (Loop Mix — Segment Looper)
Loops segments of any HTML5 video/audio on any page. Port of the YouTube Viewer's Loop Mix modal: `start, end, [loops]` lines (colon end = absolute, plain number = duration), generated table with per-row ▶, paste-from-clipboard button, white-noise burst at loop seams, floating chip (pause/resume + cancel + always-visible segment table with per-row ▶) while a loop runs, playback continues after the final loop. Version-stamped singleton (`window.__lmx`) tears down stale injected DOM on upgrade.

### yt-notes (Click Transcript to Collect)
Lazy note-taking on YouTube watch pages. No popup — the toolbar icon toggles capture mode directly via an `action.onClicked` service worker (event-driven exception to the no-background-scripts convention). Two transcript sources: (1) a downloaded `transcripts/<videoId>.json` (`[{"start": secs, "text": ...}]`, written by the external `yt_notes.py` / `ytnotes` shell function) auto-loaded by video ID via `fetch(chrome.runtime.getURL(...))` — exposed through `web_accessible_resources` and picked up from disk per fetch, so no extension reload is needed for new downloads — rendered in the panel with follow-along highlight; (2) fallback interception of clicks on YouTube's own transcript segments (capture phase, so the video doesn't seek). Collected lines carry markdown timestamp links (`[H:MM:SS](...&t=Ns) text`); typed notes are stamped with the video's current playback time. A floating dialog shows compact `[n]` chips per collected line with a typed-note input and Copy+Clear/Clear/close buttons. Every append rewrites the clipboard with the full blank-line-joined list. Version-stamped singleton (`window.__ytn`).

### copy-text-tooltip
Select any text on a page and a tooltip appears beside it with a one-click Copy button (snippet preview + char count, `navigator.clipboard` with `execCommand` fallback). Toolbar-icon toggle via `action.onClicked`, no popup. A floating ON/OFF chip (bottom-right) shows state — click to pause/resume, its `x` to deactivate. `mousedown` capture-phase handler closes the tooltip on outside press; presses inside are guarded and shielded from the page (`stopPropagation`, plus `preventDefault` on mousedown so the selection survives until Copy is clicked). Version-stamped singleton (`window.__ctx`).

### transcript-notes (Paste, Click, Collect)
Source-agnostic note-taking from any pasted transcript (Coursera, lectures, talks). Toolbar-icon toggle, no popup. Paste via a textarea or direct `navigator.clipboard.readText()` (with manual-paste fallback when blocked); text is split into sentences (`.?!` boundaries, line-split fallback for punctuation-less caption dumps) with `[MUSIC]`/`[APPLAUSE]`-style noise markers stripped. Rows toggle-collect on click (green), typed notes append via an input row. Export = all entries in insertion order (sentences and typed notes interleaved as collected), blank-line separated, via clipboard copy or a Blob-URL `.txt` download. Version-stamped singleton (`window.__tnx`).

### gradient (Gradient Line)
A thin moving spectrum line fixed to the top of any page. Toolbar-icon toggle via `action.onClicked` service worker, no popup; click again to remove. Animated with the Web Animations API (CSP-safe, static under reduced-motion). Standalone replacement for the activity line inside yt-controls. Version-stamped singleton (`window.__grd`).

### page-scraper
One-keystroke page scraper. `Alt+Shift+S` (a `commands` shortcut, plus toolbar icon) injects `inject.js` via an `action.onClicked`/`commands.onCommand` service worker; no popup. Helper chosen per URL via `distinguish.txt` (`"*wsj*" : "use helper function wsj()"`, glob on full URL, first match wins, default `article()`; read by the service worker and passed in as `window.__scrRules`). Helpers in `inject.js`: `x()` (X/Twitter threads: scrolls, labels main tweet / thread replies / comments), `wsj()` (`p[data-type="paragraph"]` articles), `youtube()` (open transcript panel -> `[H:MM:SS]` blocks), `devto()` (dev.to API markdown + frontmatter, as in `scraper/`), `article()` (generic). Result opens in an overlay with auto-copy + Copy button; same shortcut or Esc closes. Adapted from the Twitter-thread and article-with-headers bookmarklets. Version-stamped singleton (`window.__scr`).

### number-generator (Random Number Generator)
Toolbar-icon toggle (`action.onClicked` service worker, no popup) opens a Shadow DOM modal that generates random digit strings (default 10 digits, 1-30). Uses `crypto.getRandomValues` with rejection sampling (bytes >= 250 discarded, no modulo bias); numbers stay strings so leading zeros are allowed. Session dedupe via an in-memory `Set` with a 1000-retry cap ("pool exhausted"). Auto-copies each result; last-20 history (click to copy) and Clear; Space/Enter generates, Esc closes. History is memory-only (no storage permission). Version-stamped singleton (`window.__rng`).

### copy-reader
Simpler sibling of page-reader: no scraping, just the copied text. Toolbar icon (`action.onClicked` service worker, no popup) arms a per-tab `copy` listener and opens the reader (selection, else last-read text; never toggles off); highlight + Cmd+C opens a Shadow DOM reader (click-a-sentence TTS, Space play/pause, speed, font size saved in `chrome.storage.local`, Esc closes). Reading auto-starts 500ms after opening. The copy is not intercepted. Version-stamped singleton (`window.__crd`).

### copy-reader-clipboard
Clipboard sibling of copy-reader: the toolbar icon reads the current clipboard (`navigator.clipboard.readText`, `execCommand('paste')` fallback, `clipboardRead` permission) into the same reader and auto-starts after 500ms. No copy listener. Version-stamped singleton (`window.__crc`).

### sheets-copy
Toolbar-icon click (`action.onClicked` service worker, no popup) copies the current Google Sheets tab to the clipboard. Fetches the tab's CSV export (Sheets renders on canvas, so no DOM scraping), writes TSV + HTML table via a `copy` event in the page. Exception to the minimal-permissions convention: host permissions for `docs.google.com/spreadsheets` and `*.googleusercontent.com` (export redirect), plus `clipboardWrite`.

### sheets-copy-to-comma-delimited
Duplicate of sheets-copy that copies comma-separated plain text (CSV quoting, no HTML table). Icon has a "," badge at top right.

## Conventions

- All extensions use Manifest V3 with minimal permissions (`activeTab` + `scripting`)
- No background scripts, no persistent permissions, no data collection
- Extensions inject into the active tab via `chrome.scripting.executeScript` from a popup
- Cannot inject on `chrome://` pages (Chrome security restriction)
- Icons are generated via Python/Pillow scripts

## Editing Injected Scripts (gotchas)

Injected files (`looper/popup.js`, `yt-notes/inject.js`) keep **string literals pure ASCII**:
non-ASCII chars appear either as literal `\uXXXX` escape sequences (8 ASCII bytes in the file,
e.g. `'  \u00B7  '`) or are built with `String.fromCharCode(0xXXXX)` / `String.fromCodePoint(...)`.

**Why:** the injected function is serialized and re-run in the tab's JS realm. A literal
multibyte char in a string turns into mojibake if the charset is misdetected; escapes and
`fromCharCode` can't be misdetected. (Comments are exempt — em-dashes etc. there are fine.)

**Edit-tool trap:** putting `\u00B7` in an Edit `old_string`/`new_string` gets unicode-decoded
to the actual `·` character before the match runs, so it never matches the literal backslash-
escape bytes in the file. `\\u00B7` doesn't help either (passes through as two backslashes).

**Workarounds (fastest path):**

1. Check what's actually in the file first: `sed -n 'NNNp' file | od -c` shows literal bytes.
2. Never anchor `old_string` on a string containing `\uXXXX` — anchor on escape-free text
   instead (e.g. replace only the *prefix* of a line, leaving the escaped tail untouched).
3. In `new_string`, write non-ASCII as `String.fromCharCode(0xXXXX)` — not the literal glyph,
   not a `\uXXXX` escape.
4. After a prefix edit, re-read the merged line — partial replacements can eat a space
   (e.g. produced `firstLine ?'` instead of `firstLine ? '`).
5. Verify after editing: `node --check file` for syntax, and
   `LC_ALL=C grep -n '[^ -~]' file` (BSD grep on macOS — `-P` doesn't exist) to confirm no
   non-ASCII leaked into string literals; comment lines will match and can be eyeballed past.

**Version-stamp rule:** any change to injected code must bump the singleton version
(`LMX_VERSION` in looper, the `window.__ytn` version in yt-notes) so the next toolbar-icon
click tears down stale DOM/closures. Then reload at `chrome://extensions` and click the icon.

## Adding a New Extension

1. Create a folder with `manifest.json`, `popup.html`, `popup.js`, icons, and `README.md`
2. Use `activeTab` + `scripting` permissions pattern
3. Inject functionality via `chrome.scripting.executeScript` with a self-contained function
4. Add a README describing installation and usage
