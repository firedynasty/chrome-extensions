# Sheets Copy (Comma)

Click the toolbar icon on a Google Sheet to copy the current tab to the clipboard,
with cells separated by `,`.

## Install
1. Open `chrome://extensions` and turn on Developer mode.
2. Click "Load unpacked" and pick this folder.
3. Pin "Sheets Copy (Comma)" to the toolbar.

## What gets copied
- The visible sheet tab only, as comma-separated plain text.
- Cells containing a comma, quote or line break are wrapped in quotes (standard CSV).
- Displayed values: no formulas, colors, fonts or merged cells.
- Hidden or filtered rows may be included, unlike a manual select-all copy.

## Permissions
`docs.google.com/spreadsheets` and `*.googleusercontent.com` are needed to download
the CSV export (Google redirects it to the second host). Nothing is stored or sent elsewhere.

Optional shortcut: `chrome://extensions/shortcuts`, "Activate the extension".
