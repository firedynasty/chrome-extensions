# Page Reader

Scrape the current page to a centered, non-editable reader modal with interactive text-to-speech (TTS), sentence jumping, and reading position memory.

Adapted from two bookmarklets: the X/Twitter thread scraper and the article-with-headers copier.

## Install

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** and choose this `page-reader` folder

## Usage

- Press **Alt+Shift+S** (Option+Shift+S on Mac) or click the toolbar icon
- A centered modal opens displaying the article rendered in clean paragraphs
- **Font Size Controls**:
  - Click **A−** and **A+** in the header to decrease or increase font size (12px to 28px)
  - Your chosen font size is automatically saved across all websites via `chrome.storage.local`
- **Large Narrow Page-Down Button**:
  - A tall, narrow button along the left of the reading area with indicators at top, middle, and bottom
  - Clicking it anywhere easily pages down through the text without scrolling
- **Listen / TTS**:
  - Click **▶ Play** (or press **Spacebar**) to start reading aloud
  - Click **⏸ Pause** (or press **Spacebar**) to pause
  - Cycle playback speed (**1x**, **1.25x**, **1.5x**, **2x**)
  - Automatically skips reading bracketed content like YouTube timestamps `[0:04:29]` or tags `[Music]`
- **Jump to Any Sentence / Pause**:
  - **Left-click** any sentence to start reading from it; click the same sentence again while playing to **pause**
  - **Right-click** any sentence inside the modal to speak from it (or pause if it is currently playing)
- **Read from Selection on Webpage**:
  - Highlight any text on the webpage, right-click, and choose **"Read page from here in Page Reader"**; the modal opens and immediately reads from that point
- **YouTube video jump & top-nav controls** (no read-aloud on youtube.com):
  - Clicking or right-clicking a transcript sentence, pressing the footer **Play**/**Space**, or using **"Read page from here"** on selected transcript text jumps and plays the video from that timestamp while keeping the reader modal open
  - The top navbar shows the live video playback time (`m:ss` / `h:mm:ss`), a **Go** button to scroll and highlight the transcript at the current playback time, and a **▶ Play / ⏸ Pause** button to play or pause the video without closing the modal
  - Opening the reader highlights and centers the transcript line for the video's current time
- **Position Memory**:
  - Remembers where you left off per URL; reopening the modal automatically cues up to your last-read sentence
- **Dismiss**:
  - Press **Esc**, **✕**, the **Close** button, or click the background scrim

## Visual Style

- The modal is built inside a **Shadow DOM** so host page CSS cannot interfere
- Follows `prefers-color-scheme` automatically for light and dark themes matching `vercel_speech`
- Highlights active sentence in real time with the theme's `--hl` color and auto-scrolls down
- Uses native system UI fonts; no Copy button clutter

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

To add a site: write a helper returning `{ title, body, summary }`, register it in `HELPERS` in `inject.js`, add a line to `distinguish.txt`.

Cannot run on `chrome://` pages (Chrome security restriction).

## Icons

```bash
python generate_icons.py
```
