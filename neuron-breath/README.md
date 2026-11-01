# Neuron Breath

A short break from thinking on the computer. Click the toolbar icon and an overlay opens on the current page with five tabs (Dots, Breathe, Crossword, Chess, Sudoku), starting on Breathe.

## Dots

A glowing network of dots joined by thin lines (a nod to the brain-neurons picture). Look at it, estimate how many dots there are, type your guess into **Your count** and press **Check** (or Enter) to see the real number and how far off you were. **New dots** draws a fresh network of 18-60 dots. A stopwatch next to it counts this session; it starts at 0:00 when the Dots tab opens and resets when you switch tabs or close the overlay (New dots does not reset it).

## Breathe

Box breathing, 4 seconds each: breathe in, hold, breathe out, hold. A white circle grows and shrinks with the breath, a ring fills around it over the 16-second cycle, and the current phase and seconds left are shown inside. A stopwatch above the ring counts the time of this session; it starts at 0:00 when you open Breathe and resets when you switch back to Dots or close the overlay.

## Crossword

A two-minute themed crossword with a fresh grid each time (the same page as Pocket Crossword in the games site, copied into `crossword/`). Pick a theme and press **New puzzle**; your last 10 puzzles, progress, and any custom themes you add are saved in the extension's own `localStorage`, so they follow you across sites. The "Themes & word lists" panel can import more themes from a JSON file (for example a raw GitHub URL). The notes box is hidden on this tab to give the grid room. Esc closes the overlay.

When updating the puzzle, edit `games/crossword/` in the games repo and copy `index.html` and `crossword.js` over to `crossword/`.

## Chess

A quick chess puzzle: open the tab and you are on a puzzle in a couple of seconds (the same page as `games/chess/puzzle.html` in the games site, copied into `chess/`). 160 puzzles from the [Lichess puzzle database](https://database.lichess.org/#puzzles) (CC0), easiest first, with the wikipedia piece images. Tap a piece, then its square. **Hint** highlights the piece to move, **Skip** moves on, **Next** appears once you solve one. Solved puzzles are remembered in the extension's own `localStorage`, so progress follows you across sites. `chess.js` 0.10.3 is bundled locally (`chess/chess.min.js`) because extension pages cannot load scripts from a CDN.

## Sudoku

Pocket Sudoku: Mini 4x4, Midi 6x6, Easy and Hard 9x9, each freshly generated with exactly one solution (the same page as `games/sudoku/` in the games site, copied into `sudoku/`). Type digits or tap the number pad, **Notes** toggles pencil marks (key `n`), **Hint**, **Check**, **Erase**, **New puzzle**. The notes box is hidden on the Crossword, Chess and Sudoku tabs to give them room. Esc closes the overlay.

When updating either page, edit it in the games repo and copy the files over (`chess/puzzle.js` and `sudoku/sudoku.js` are the page scripts split out of the original single-file pages, because extension pages do not allow inline scripts).

## Notes

A 3-line notes box sits at the bottom of both tabs. It saves automatically and is shared across all sites and sessions (stored with `chrome.storage.local`, which is why this extension asks for the `storage` permission). Drag its corner to make it taller.

## Usage

- Click the toolbar icon to open the overlay; click it again, press **Esc**, click **Close**, or click outside the panel to close it
- Applies to the current tab only and ends when the page reloads or navigates to a new document
- Respects the system "reduce motion" setting (dots stop drifting and twinkling; the breathing circle still moves because the breath timing is the point)

## Install

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked** and choose this `neuron-breath` folder

Cannot run on `chrome://` pages (Chrome security restriction).

## Icons

Regenerate with:

```bash
python generate_icons.py
```
