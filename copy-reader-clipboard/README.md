# Copy Reader Clipboard

Click the toolbar icon and the text on your clipboard opens in a reader and is read aloud.

## Install

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** and choose this `copy-reader-clipboard` folder

## Usage

- Copy text anywhere (any app), then click the toolbar icon on a web page
- Reading starts by itself after half a second
- **Play** / **Pause** or **Space** controls reading; click a sentence to start there
- **1x** cycles speed, **A-** / **A+** change font size
- **Esc**, **Close**, or clicking outside dismisses the reader

Uses the `clipboardRead` permission; the clipboard is read only when you click the icon.
Cannot run on `chrome://` pages.

## Icons

```bash
python3 generate_icons.py
```
