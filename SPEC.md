# Games — PWA Spec (v1)

A personal, ad-free collection of classic puzzle and card games, installed to the iPhone home screen and fully playable offline.

Home-screen name: **Games**. Hosted on GitHub Pages.

---

## 1. Goals and non-goals

**Goals**
- No ads, accounts, tracking or network calls after the first load.
- One shared "early desktop" look: grey bevelled chrome, pixel type, chunky 3D borders.
- As little text as possible. Icons, numbers and familiar symbols carry the meaning, and words appear only where nothing else will do.
- Any game picks up exactly where it was left, every time.
- No sound anywhere.
- Feels native on iPhone: no bounce scroll, no accidental zoom or text selection, respects the notch and home bar.

**Non-goals (v1)**
- Online play, leaderboards, cloud sync.
- Android-specific install flows (it will work there, but isn't being tuned for it).
- Copying any existing game's name, art, sounds or level packs. All visuals and levels are original.

---

## 2. Platform and tech

| Area | Decision |
|---|---|
| Target | iPhone Safari, installed via Share → Add to Home Screen. Portrait first. |
| Stack | TypeScript + Vite, no UI framework. DOM/CSS for chrome and grid games, `<canvas>` only where it helps (e.g. the Solitaire win animation). |
| PWA | `vite-plugin-pwa` (Workbox): precache everything, `display: standalone`, app icons + iOS splash images. |
| Storage | `localStorage` for settings, stats and saved games; IndexedDB only for large puzzle packs. Home-screen PWAs on iOS are exempt from Safari's 7-day storage eviction. |
| AI / heavy work | Web Workers (Checkers AI, Sudoku generation, Mahjong deal generation) so the UI never stalls. |
| Hosting | GitHub Pages, deployed by a GitHub Actions workflow on push to `main`. |
| Bundle budget | < 500 KB gzipped, excluding puzzle packs. |

**iOS notes to design around**
- No Vibration API in Safari, so no haptics. All feedback is visual.
- Use `env(safe-area-inset-*)` and set `touch-action`, `user-select: none` and `overscroll-behavior: none`, and block the double-tap zoom.
- Long-press must not trigger the iOS callout or magnifier (`-webkit-touch-callout: none`).

---

## 3. Visual language

- **Palette:** desktop grey `#C0C0C0`, white highlight, dark-grey shadow `#808080`, black outline, a navy title bar, and a teal desktop background. Each game adds its own accents (felt green, wood, number colours).
- **Bevels:** 2px outset for raised elements, inset when pressed or for wells (counters, boards).
- **Type:** one bundled OFL-licensed pixel font for numbers and the rare label. Seven-segment style red-on-black digit counters for timers and scores.
- **Sprites:** original pixel-art icons drawn as inline SVG, crisp at @2x/@3x (`image-rendering: pixelated`). Inspired by the era, not copied from any OS.
- **Motion:** short, steppy and snappy (100–150 ms). Nothing floaty.

---

## 4. App shell

**Home ("desktop")**
- Teal background with a grid of pixel-art game icons and no labels by default (a long-press shows the name in a tooltip).
- A small icon on a saved game marks it as resumable.
- A gear icon in the corner opens settings.

**Game window**
- Each game opens as a full-screen "window": a navy title bar holding a close button (back to home), a game icon (doubles as the menu) and a gear.
- Below it, a toolbar strip with the game's counters and icon buttons (new, undo, hint…).
- Menus are drop-down panels in the same bevelled style, mostly icons.

**Shared controls (icon only)**
`☺ new game` · `↶ undo` · `? hint` · `⚙ settings` · `▦ difficulty / size`

**Desktop tray** (bottom right of home): a stats button and a settings button.

**Stats window:** one panel per game with icon-labelled counters (best times, wins, scores, puzzles solved); dashes mean "not yet".

**Settings window:** desktop colour (six swatches, also used for the status bar) and reset all stats (tap once to arm, again within 3 s to confirm). Saved games are never touched.

**Launch screens:** teal with the app icon, generated for every current iPhone size by `npm run icons`.

**Persistence:** auto-save after every move. Reopening a game resumes it. Each game keeps its own stats (wins, best time or score, streak).

---

## 5. Games

### 5.1 Minesweeper
- **Sizes:** 9×9 / 10 mines · 16×16 / 40 · 16×30 / 99 (shown portrait as 30×16, with pinch-zoom and pan).
- **Input:** tap reveals; long-press (~300 ms) flags; tapping a satisfied number chords; a toolbar toggle makes taps place flags instead.
- **Rules:** the first tap is always safe and opens an area. Optional `?` marks.
- **Toolbar:** mine counter · smiley (new game, and shows win/lose state) · timer.
- **Stats:** best time per size.

### 5.2 Checkers (vs computer only)
- American/English rules on an 8×8 board. Captures are mandatory, multi-jumps chain, and a piece reaching the far row becomes a king.
- **Difficulty:** easy / medium / hard. Minimax with alpha-beta in a worker at increasing depth; easy adds some randomness.
- **Input:** tap a piece and its legal destinations highlight; tap one to move. Drag also works.
- **Extras:** undo (takes back your move and the AI's), choose your colour, draw by repetition or by 40 moves without progress.
- **Stats:** W/L/D per difficulty.

### 5.3 Sliding block puzzle (original version of the "get the red block out" genre)
- **Board:** a 6×6 grid with an exit gap on the right edge of row 3. Blocks are 2–3 long and move only along their own axis.
- **Goal:** slide the red target block out through the exit.
- **Levels:** generated offline by a build-time script. It creates random boards, solves each one with BFS for its minimum move count, and keeps the hard, unique ones. Ships as a JSON pack of about 1,000 puzzles in four tiers sorted by minimum moves.
- **Input:** drag blocks; they snap to cells and collide.
- **Toolbar:** puzzle number ◀ ▶ · moves / par (par = solver minimum) · undo · reset · hint (solver's next move).
- **Progress:** solved and "solved at par" markers on a puzzle-picker grid.
- **Look:** bevelled grey and coloured blocks rather than wood, to match the theme.

### 5.4 Solitaire (Klondike)
- **Options:** draw 1 / draw 3 (toggle in the bottom bar; applies to an untouched deal at once, otherwise from the next deal); unlimited passes through the stock.
- **Input:** drag cards or stacks; tapping a card sends it to the best legal spot (foundation first, then a move that uncovers a face-down card).
- **Extras:** unlimited undo (a new deal is undoable too); a finish button enables once every card is face up.
- **Later:** "winnable deals only" toggle (needs a solver and a pre-checked seed list).
- **Win:** the classic bouncing card cascade on canvas; tap to skip.
- **Toolbar:** moves · new · timer. No points scoring.
- **Stats:** games played and won, best time, fewest moves.

### 5.5 2048
- 4×4 board, swipe (or arrow keys) to slide and merge, with standard 90% 2s / 10% 4s spawns.
- Tiles are bevelled squares; colour steps up with the value in a limited retro palette.
- **Toolbar:** score · best · undo (1 step) · new.
- You can keep playing after reaching 2048.

### 5.6 Sudoku
- **Difficulty:** easy / medium / hard / expert, graded by which solving techniques the puzzle needs. Every puzzle has exactly one solution.
- **Generation:** in a worker, with a small pre-generated buffer so there's no wait.
- **Input:** tap a cell, then tap 1–9 on a keypad; a pencil toggle switches to candidate marks.
- **Extras:** highlights the row, column and box plus matching digits; optional mistake checking; hint fills one cell; undo.
- **Toolbar:** timer · difficulty · pencil · undo · hint.

### 5.7 Mahjong solitaire (tile matching)
- Remove pairs of matching tiles that are free (nothing on top, and an open left or right side). Any flower matches any flower, any season any season.
- **Layouts:** Pyramid (80), Cross (68), Castle (74) and the traditional 144-tile Turtle turned on its side so it fits a portrait screen (tiles about 31 pt wide on an iPhone). The layout button cycles them; it switches at once on an untouched board, otherwise from the next game.
- **Deals:** always solvable, built in reverse by placing pairs (each row grows outward from one tile so no gaps get trapped). Shuffle re-deals the remaining tiles, still solvable; the shuffle button flashes when no moves are left.
- **Tiles:** original pixel-art faces for all 42 kinds (dots, bamboo, characters, winds, dragons, flowers, seasons).
- **Input:** tap one tile, then its match. Blocked tiles are dimmed slightly and shake when tapped.
- **Extras:** hint (flashes a pair) · shuffle · undo.
- **Toolbar:** tiles left · new · timer. **Stats:** played, won and best time per layout.

### 5.8 Bubble shooter
- **Board:** a hex-packed field of coloured bubbles hanging from the top, 8 columns wide, with a launcher at the bottom.
- **Play:** drag anywhere to aim (a dotted guide shows the path, including one wall bounce) and release to fire. A shot sticks to the field where it lands. Groups of 3+ of one colour pop, and any bubbles no longer connected to the ceiling fall and score bonus points.
- **Pressure:** after every 5 shots that pop nothing, the field drops down one row. The game is lost when a bubble crosses the bottom line.
- **Modes:** endless (new rows keep coming, chase a high score) and puzzles (a fixed starting field, clear it in as few shots as possible).
- **Colours:** 4–6 colours depending on progress. Each colour also has a pixel pattern, so it never relies on colour alone. Only colours still on the board are dealt to the launcher.
- **Extras:** tap the next bubble to swap it with the current one. No undo (it's an action game).
- **Rendering:** `<canvas>` at a fixed 60 fps, pauses when the app is in the background.
- **Toolbar:** score · best · new.
- **Stats:** best score (endless), fewest shots per puzzle.

---

## 6. Accessibility and comfort
- Tap targets ≥ 44 pt (except where the game itself is the grid, e.g. expert Minesweeper, which uses zoom instead).
- Never rely on colour alone: Minesweeper numbers, card suits and 2048 values stay readable in greyscale.
- Respect `prefers-reduced-motion` (skips win animations).

---

## 7. Project structure (proposed)

```
games/
  index.html
  src/
    shell/        home, window chrome, menus, settings, storage
    ui/           bevel components, counters, icons (SVG sprites)
    games/
      minesweeper/ checkers/ blocks/ solitaire/ 2048/ sudoku/ mahjong/ bubbles/
        index.ts  (implements a common Game interface: mount, unmount, save, load)
    workers/      checkers-ai, sudoku-gen, mahjong-gen, klondike-solver
  scripts/        blocks-level-generator, solitaire-seed-generator
  public/         icons, splash, font, puzzle packs
```

**Common Game interface:** `mount(el, savedState?)`, `serialize()`, `destroy()`, plus a list of toolbar items. That keeps the shell game-agnostic.

---

## 8. Milestones

1. **Shell + PWA:** home screen, window chrome, storage, offline, installable on iPhone.
2. **2048:** smallest game, proves the input, saving and animation patterns.
3. **Minesweeper.**
4. **Sliding block puzzle** + level generator script.
5. **Solitaire.**
6. **Sudoku.**
7. **Checkers** + AI.
8. **Mahjong.**
9. **Bubble shooter.**
10. **Polish:** icons, splash screens, stats screen, real-device testing.

Each milestone ends with the game installed and played on the iPhone.
