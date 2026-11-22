# Page Scraper

Scrape the current page to text with one keystroke. A panel opens with the result (auto-copied to the clipboard when the page allows it) and a Copy button.

Adapted from two bookmarklets: the X/Twitter thread scraper and the article-with-headers copier.

## Install

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** and choose this `page-scraper` folder

## Usage

- Press **Alt+Shift+S** (Option+Shift+S on Mac) or click the toolbar icon
- Press it again, **Esc**, or **Close** to dismiss the panel
- Change the shortcut at `chrome://extensions/shortcuts`

## Choosing a helper per URL (`distinguish.txt`)

`distinguish.txt` maps URL patterns to helper functions in `inject.js`:

```
"*://x.com/*" : "use helper function x()"
"*wsj*"       : "use helper function wsj()"
"*youtube.*"  : "use helper function youtube()"
"*://dev.to/*" : "use helper function devto()"
```

- `*` matches anything; matched against the full URL, case-insensitive; first match wins
- No match falls back to `article()`
- Edited rules are read on every run (reload the extension if Chrome serves a cached copy)

| Helper | Output |
|--------|--------|
| `x()` | Scrolls ~5 screens, collects tweets, labels MAIN TWEET / THREAD REPLY / COMMENT with author, time, engagement |
| `wsj()` | Title + URL, then `h2`-`h4` as markdown headings, paragraphs, list items. Needs `p[data-type="paragraph"]` |
| `youtube()` | Transcript panel (open it first) as `[H:MM:SS]` + text blocks under the video URL |
| `devto()` | Markdown with frontmatter (title, author, date, tags, canonical) from the dev.to API |
| `article()` | Same output; uses `<article>`/`<main>`/`<body>` |

To add a site: write a helper returning `{ body, summary }`, register it in `HELPERS` in `inject.js`, add a line to `distinguish.txt`.

Cannot run on `chrome://` pages (Chrome security restriction).

## Icons

```bash
python generate_icons.py
```
