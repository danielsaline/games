import type { GameDef, GameHost, GameInstance } from '../../shell/types';
import type { Store } from '../../shell/storage';
import { h, iconButton } from '../../ui/dom';
import { ICONS, tierIcon } from '../../ui/icons';
import { pixelSvg } from '../../ui/pixel';
import { counter } from '../../ui/segment';
import { boxOf, colOf, PEERS, rowOf, type Grid, type Level } from './logic';
import { PuzzleSupply } from './supply';
import './style.css';

interface Game {
  level: Level;
  given: Grid;
  solution: Grid;
  values: Grid;
  /** Pencil marks per cell as a bitmask (bit d = digit d). */
  notes: number[];
  elapsedMs: number;
  won: boolean;
  hints: number;
}

/** Undo entry: a board edit, or a whole previous game (undoing a new game). */
type Snapshot = { values: Grid; notes: number[] } | { game: Game };

interface Saved {
  game: Game | null;
  history: Snapshot[];
}

interface Prefs {
  level: Level;
  check: boolean;
}

interface Stats {
  played: Partial<Record<Level, number>>;
  won: Partial<Record<Level, number>>;
  best: Partial<Record<Level, number>>;
}

const HISTORY_CAP = 200;

const PENCIL = pixelSvg([
  '.........kkk',
  '........kffk',
  '.......kkffk',
  '......kyykk.',
  '.....kyyyk..',
  '....kyyyk...',
  '...kyyyk....',
  '..kyyyk.....',
  '.kwwyk......',
  '.kwwk.......',
  'kkkk........',
  'kk..........',
]);

const ERASER = pixelSvg([
  '.....kkkkkk.',
  '....kffffffk',
  '...kffffffkk',
  '..kffffffkwk',
  '.kkkkkkkkwk.',
  'kwwwwwwkwk..',
  'kwwwwwwkk...',
  'kkkkkkkk....',
]);

const CHECK = pixelSvg([
  '..........kk',
  '.........kkk',
  '........kkk.',
  'kk.....kkk..',
  'kkk...kkk...',
  '.kkk.kkk....',
  '..kkkkk.....',
  '...kkk......',
]);

const icon = (() => {
  const g: string[][] = Array.from({ length: 15 }, (_, y) =>
    Array.from({ length: 15 }, (_, x) => (x % 5 === 0 || y % 5 === 0 || x === 14 || y === 14 ? 'k' : 'w')),
  );
  // a few "digits" as coloured dots in the boxes
  const dots: [number, number, string][] = [[2, 2, 'k'], [7, 2, 'b'], [12, 7, 'k'], [2, 12, 'b'], [7, 7, 'k'], [12, 12, 'b']];
  for (const [x, y, ch] of dots) {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (!(dx && dy)) g[y + dy][x + dx] = ch;
  }
  return pixelSvg(g.map((r) => r.join('')));
})();

export const sudoku: GameDef = {
  id: 'sudoku',
  name: 'Sudoku',
  icon,
  inProgress(store: Store) {
    const g = store.get<Saved>('save')?.game;
    return !!g && !g.won && g.values.some((v, i) => v && !g.given[i]);
  },
  mount,
  stats(store) {
    const s: Stats = { played: {}, won: {}, best: {}, ...store.get<Stats>('stats') };
    const levels: Level[] = [1, 2, 3, 4];
    return [
      { icon: ICONS.cool, chips: levels.map((l) => ({ icon: tierIcon(l), value: s.won[l] ?? 0 })) },
      { icon: ICONS.clock, chips: levels.map((l) => ({ icon: tierIcon(l), value: s.best[l] })) },
    ];
  },
};

function mount(host: GameHost): GameInstance {
  const { store } = host;
  const prefs: Prefs = { level: 1, check: false, ...store.get<Prefs>('prefs') };
  const stats: Stats = { played: {}, won: {}, best: {}, ...store.get<Stats>('stats') };
  const saved = store.get<Saved>('save');
  const supply = new PuzzleSupply(store);

  let game: Game | null = saved?.game ?? null;
  let history: Snapshot[] = saved?.history ?? [];
  let sel = -1;
  let pencil = false;
  let loadToken = 0;
  let runningSince: number | null = null;

  // ----- toolbar: level · face (new game) · time -----
  const levelBtn = iconButton(tierIcon(prefs.level), 'Difficulty', () => toggleLevelMenu(), 'su-level');
  const face = iconButton(ICONS.smile, 'New game', () => newGame(prefs.level), 'face-btn');
  const timeC = counter(3);
  host.toolbar.append(levelBtn, face, timeC.el);

  // ----- board + keypad -----
  const cells: HTMLElement[] = Array(81);
  const boxes = Array.from({ length: 9 }, () => h('div.su-box'));
  for (let i = 0; i < 81; i++) {
    const el = h('div.su-cell', { 'data-i': String(i) });
    cells[i] = el;
  }
  // Append cells to boxes in reading order within each box.
  for (let b = 0; b < 9; b++) {
    for (let k = 0; k < 9; k++) {
      const i = (Math.floor(b / 3) * 3 + Math.floor(k / 3)) * 9 + (b % 3) * 3 + (k % 3);
      boxes[b].append(cells[i]);
    }
  }
  const board = h('div.su-board', {}, ...boxes);
  const keys = Array.from({ length: 9 }, (_, k) => {
    const d = k + 1;
    const btn = h('button.su-key', { type: 'button', 'aria-label': String(d) }, String(d));
    btn.addEventListener('click', () => input(d));
    return btn;
  });
  const keypad = h('div.su-keypad', {}, ...keys);
  const overlay = h('div.overlay');
  overlay.hidden = true;
  host.area.append(h('div.su-wrap', {}, board, keypad), overlay);

  // ----- bottom: pencil · erase · check   undo · hint -----
  const pencilBtn = iconButton(PENCIL, 'Pencil marks', () => {
    pencil = !pencil;
    render();
  });
  const eraseBtn = iconButton(ERASER, 'Erase', () => erase());
  const checkBtn = iconButton(CHECK, 'Show mistakes', () => {
    prefs.check = !prefs.check;
    store.set('prefs', prefs);
    render();
  });
  const undoBtn = iconButton(ICONS.undo, 'Undo', undo);
  const hintBtn = iconButton(ICONS.hint, 'Hint', hint);
  host.bottom.classList.add('su-bottom');
  host.bottom.append(h('div.su-group', {}, pencilBtn, eraseBtn, checkBtn), h('div.su-group', {}, undoBtn, hintBtn));

  // ----- timer -----
  const elapsed = () => (game ? game.elapsedMs : 0) + (runningSince == null ? 0 : performance.now() - runningSince);
  function syncTimer() {
    const run = !!game && !game.won && document.visibilityState === 'visible';
    if (run && runningSince == null) runningSince = performance.now();
    if (!run && runningSince != null) {
      if (game) game.elapsedMs = elapsed();
      runningSince = null;
    }
  }
  const tick = window.setInterval(() => timeC.set(Math.floor(elapsed() / 1000)), 250);

  function save() {
    if (game && runningSince != null) {
      game.elapsedMs = elapsed();
      runningSince = performance.now();
    }
    store.set('save', { game, history: history.slice(-HISTORY_CAP) } satisfies Saved);
  }

  // ----- game flow -----
  function newGame(level: Level) {
    closeLevelMenu();
    syncTimerStop();
    if (game && !game.won && game.values.some((v, i) => v && !game!.given[i])) {
      history.push({ game: structuredClone(game) });
    }
    prefs.level = level;
    store.set('prefs', prefs);
    levelBtn.innerHTML = tierIcon(level);
    game = null;
    sel = -1;
    render();
    const token = ++loadToken;
    void supply.take(level).then(({ puzzle, solution }) => {
      if (token !== loadToken) return;
      game = {
        level, given: puzzle, solution, values: puzzle.slice(), notes: Array(81).fill(0),
        elapsedMs: 0, won: false, hints: 0,
      };
      stats.played[level] = (stats.played[level] ?? 0) + 1;
      store.set('stats', stats);
      sel = -1;
      syncTimer();
      save();
      render();
    });
  }

  function syncTimerStop() {
    if (game && runningSince != null) game.elapsedMs = elapsed();
    runningSince = null;
  }

  function snapshot() {
    if (!game) return;
    history.push({ values: game.values.slice(), notes: game.notes.slice() });
  }

  function placeValue(i: number, d: number) {
    const g = game!;
    g.values[i] = d;
    g.notes[i] = 0;
    // Clear that digit from pencil marks in the same row, column and box.
    for (const j of PEERS[i]) g.notes[j] &= ~(1 << d);
  }

  function input(d: number) {
    if (!game || game.won || sel < 0 || game.given[sel]) return;
    snapshot();
    if (pencil) {
      if (game.values[sel]) { history.pop(); return; }
      game.notes[sel] ^= 1 << d;
    } else if (game.values[sel] === d) {
      game.values[sel] = 0;
    } else {
      placeValue(sel, d);
    }
    after();
  }

  function erase() {
    if (!game || game.won || sel < 0 || game.given[sel]) return;
    if (!game.values[sel] && !game.notes[sel]) return;
    snapshot();
    game.values[sel] = 0;
    game.notes[sel] = 0;
    after();
  }

  function hint() {
    if (!game || game.won) return;
    const g = game;
    const needs = (i: number) => !g.given[i] && g.values[i] !== g.solution[i];
    let target = sel >= 0 && needs(sel) ? sel : -1;
    if (target < 0) {
      const open = g.values.map((_, i) => i).filter(needs);
      target = open[Math.floor(Math.random() * open.length)] ?? -1;
    }
    if (target < 0) return;
    snapshot();
    placeValue(target, g.solution[target]);
    g.hints++;
    sel = target;
    after();
  }

  function undo() {
    const entry = history.pop();
    if (!entry) return;
    if ('game' in entry) {
      loadToken++;
      syncTimerStop();
      game = entry.game;
      prefs.level = game.level;
      levelBtn.innerHTML = tierIcon(game.level);
    } else if (game) {
      game.values = entry.values;
      game.notes = entry.notes;
      game.won = false;
    }
    syncTimer();
    save();
    render();
  }

  function after() {
    const g = game!;
    if (g.values.every((v, i) => v === g.solution[i])) {
      syncTimer();
      g.elapsedMs = elapsed();
      runningSince = null;
      g.won = true;
      const secs = Math.floor(g.elapsedMs / 1000);
      stats.won[g.level] = (stats.won[g.level] ?? 0) + 1;
      if (stats.best[g.level] == null || secs < stats.best[g.level]!) stats.best[g.level] = secs;
      store.set('stats', stats);
    }
    syncTimer();
    save();
    render();
  }

  // ----- difficulty menu -----
  let menu: HTMLElement | null = null;
  function toggleLevelMenu() {
    if (menu) { closeLevelMenu(); return; }
    menu = h('div.su-menu.raised', {}, ...([1, 2, 3, 4] as Level[]).map((l) => {
      const b = iconButton(tierIcon(l), `Level ${l}`, () => newGame(l));
      if (l === prefs.level) b.classList.add('on');
      return b;
    }));
    host.area.append(menu);
  }
  function closeLevelMenu() {
    menu?.remove();
    menu = null;
  }

  // ----- rendering -----
  function render() {
    const g = game;
    const selVal = g && sel >= 0 ? g.values[sel] : 0;
    for (let i = 0; i < 81; i++) {
      const el = cells[i];
      const v = g ? g.values[i] : 0;
      const cls = ['su-cell'];
      if (g) {
        if (g.given[i]) cls.push('given');
        else if (v) cls.push('user');
        if (i === sel) cls.push('sel');
        else if (sel >= 0 && (rowOf(i) === rowOf(sel) || colOf(i) === colOf(sel) || boxOf(i) === boxOf(sel))) cls.push('peer');
        if (selVal && v === selVal && i !== sel) cls.push('same');
        if (prefs.check && v && !g.given[i] && v !== g.solution[i]) cls.push('wrong');
      }
      el.className = cls.join(' ');
      if (v) {
        el.textContent = String(v);
      } else if (g && g.notes[i]) {
        let html = '<div class="su-notes">';
        for (let d = 1; d <= 9; d++) {
          const on = g.notes[i] & (1 << d);
          html += `<span class="${on && d === selVal ? 'hl' : ''}">${on ? d : ''}</span>`;
        }
        el.innerHTML = html + '</div>';
      } else {
        el.textContent = '';
      }
    }
    // Dim digits that are all placed.
    const counts = Array(10).fill(0);
    g?.values.forEach((v) => counts[v]++);
    keys.forEach((k, idx) => {
      k.classList.toggle('done', counts[idx + 1] >= 9);
      k.disabled = !g || g.won;
    });

    pencilBtn.classList.toggle('on', pencil);
    keypad.classList.toggle('pencil', pencil);
    checkBtn.classList.toggle('on', prefs.check);
    undoBtn.disabled = !history.length;
    hintBtn.disabled = !g || g.won;
    eraseBtn.disabled = !g || g.won;
    face.innerHTML = !g ? ICONS.oh : g.won ? ICONS.cool : ICONS.smile;
    timeC.set(Math.floor(elapsed() / 1000));

    overlay.replaceChildren();
    overlay.hidden = !g?.won;
    if (g?.won) {
      const big = h('div.overlay-face');
      big.innerHTML = ICONS.cool;
      overlay.append(big, h('div.overlay-buttons', {}, iconButton(ICONS.smile, 'New game', () => newGame(prefs.level))));
    }
  }

  // ----- input -----
  const onBoardDown = (e: PointerEvent) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-i]');
    if (!el || !game) return;
    closeLevelMenu();
    sel = Number(el.dataset.i);
    render();
  };
  const onKey = (e: KeyboardEvent) => {
    if (/^[1-9]$/.test(e.key)) { input(Number(e.key)); return; }
    if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') { erase(); return; }
    if (e.key === 'p') { pencil = !pencil; render(); return; }
    const moves: Record<string, number> = { ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1 };
    if (moves[e.key] != null && game) {
      e.preventDefault();
      sel = sel < 0 ? 0 : (sel + moves[e.key] + 81) % 81;
      render();
    }
  };
  const onVisibility = () => { syncTimer(); save(); };

  board.addEventListener('pointerdown', onBoardDown);
  window.addEventListener('keydown', onKey);
  document.addEventListener('visibilitychange', onVisibility);

  if (!game) newGame(prefs.level);
  else { syncTimer(); render(); }
  // Warm the buffer for every level in the background.
  window.setTimeout(() => void supply.fillAll(), 1500);

  return {
    destroy() {
      clearInterval(tick);
      syncTimerStop();
      store.set('save', { game, history: history.slice(-HISTORY_CAP) } satisfies Saved);
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVisibility);
      supply.dispose();
    },
  };
}
