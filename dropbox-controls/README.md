# Dropbox Loop Controls

A-B loop, playback speed, and seek nudges for videos previewed in the Dropbox
web app (e.g. `dropbox.com/home/videos/basketball?quickview=id:...`).

Load this folder as an unpacked extension at `chrome://extensions`, open a
video in Dropbox quickview, then click the toolbar icon to show or hide the
control bar. The bar sits near the top of the window, below Dropbox's search
bar, so it doesn't cover the player controls at the bottom.

## Controls

- **-5s / -1s / +1s / +5s** — nudge the playhead.
- **Set A / Set B** — mark the loop start/end at the current time. The boxes
  are editable too (`90`, `1:30`, or `1:02:30`).
- **Loop A→B** — jump to A and replay A→B forever. Click again to stop.
- **Clear** — forget A/B.
- **1x** — cycle speed 1x → 0.75x → 0.5x → 0.25x.

Keyboard (while the bar is visible, not while typing): **A** set A, **B** set
B, **L** toggle loop, **S** cycle speed.

A/B marks are saved per file (keyed by the `quickview` id in the URL), so
reopening the same video restores them. Moving to the next/previous file in
quickview loads that file's marks and stops any running loop.

After updating the extension, reload it at `chrome://extensions` and refresh
the Dropbox tab.
