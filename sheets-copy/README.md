# Sheets Copy

Click the toolbar icon on a Google Sheet to copy the current tab to the clipboard.

## Install
1. Open `chrome://extensions` and turn on Developer mode.
2. Click "Load unpacked" and pick this folder.
3. Pin "Sheets Copy" to the toolbar.

## What gets copied
- The visible sheet tab only, as tab-separated text and an HTML table.
- Displayed values: no formulas, colors, fonts or merged cells.
- Hidden or filtered rows may be included, unlike a manual select-all copy.

## Permissions
`docs.google.com/spreadsheets` and `*.googleusercontent.com` are needed to download
the CSV export (Google redirects it to the second host). Nothing is stored or sent elsewhere.

Optional shortcut: `chrome://extensions/shortcuts`, "Activate the extension".
