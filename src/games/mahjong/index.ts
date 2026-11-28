import type { GameDef, GameHost, GameInstance } from '../../shell/types';
import type { Store } from '../../shell/storage';
import { h, iconButton } from '../../ui/dom';
import { ICONS } from '../../ui/icons';
import { pixelSvg } from '../../ui/pixel';
import { counter } from '../../ui/segment';
import { FACE_SVGS } from './faces';
import { LAYOUTS, type Layout } from './layouts';
import { deal, EMPTY, findPair, geometry, isFree, matches, reshuffle, type Geometry } from './logic';
import './style.css';

interface Saved {
  layout: string;
  faces: number[];
  history: number[][];
  elapsedMs: number;
  won: boolean;
  counted: boolean;
}

interface Prefs {
  layout: string;
}

type Stats = Record<string, { played: number; won: number; best?: number }>;

const HISTORY_CAP = 160;

const SHUFFLE = pixelSvg([
  '........k...',
  '........kk..',
  'kkkkkkkkkkk.',
  '........kk..',
  '...k....k...',
  '..kk........',
  '.kkkkkkkkkkk',
  '..kk........',
  '...k........',
]);

const icon = (() => {
  const g: string[][] = Array.from({ length: 15 }, () => Array(15).fill('.'));
  const tile = (x0: number, y0: number) => {
    for (let y = y0; y < y0 + 11; y++) for (let x = x0; x < x0 + 9; x++) {
      const edge = x === x0 || y === y0 || x === x0 + 8 || y === y0 + 10;
      g[y][x] = edge ? 'k' : 'w';
    }
    for (let y = y0 + 1; y < y0 + 11; y++) if (x0 + 9 < 15) g[y][x0 + 9] = 'd';
    for (let x = x0 + 1; x < x0 + 10 && x < 15; x++) if (y0 + 11 < 15) g[y0 + 11][x] = 'd';
  };
  tile(5, 0);
  tile(1, 3);
  // red frame on the front tile
  for (let y = 5; y <= 11; y++) for (let x = 3; x <= 7; x++) {
    if (y === 5 || y === 11 || x === 3 || x === 7) g[y][x] = 'r';
  }
  return pixelSvg(g.map((r) => r.join('')));
})();

/** Pictogram of a layout, shaded by height. */
function layoutIcon(l: Layout): string {
  const maxX = Math.max(...l.positions.map((p) => p.x)) + 2;
  const maxY = Math.max(...l.positions.map((p) => p.y)) + 2;
  const top = Array.from({ length: maxY }, () => Array(maxX).fill(-1));
  for (const p of l.positions) {
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) top[p.y + dy][p.x + dx] = Math.max(top[p.y + dy][p.x + dx], p.z);
  }
  const shade = ['w', 'd', 'k', 'k', 'k'];
  return pixelSvg(top.map((row) => row.map((z) => (z < 0 ? '.' : shade[z])).join('')));
}

export const mahjong: GameDef = {
  id: 'mahjong',
  name: 'Mahjong',
  icon,
  inProgress(store: Store) {
    const s = store.get<Saved>('save');
    return !!s && !s.won && s.history.length > 0;
  },
  mount,
  stats(store) {
    const s = store.get<Stats>('stats') ?? {};
    return [
      { icon: ICONS.cool, chips: LAYOUTS.map((l) => ({ icon: layoutIcon(l), value: s[l.id]?.won ?? 0 })) },
      { icon: ICONS.clock, chips: LAYOUTS.map((l) => ({ icon: layoutIcon(l), value: s[l.id]?.best })) },
    ];
  },
};

function mount(host: GameHost): GameInstance {
  const { store } = host;
  const prefs: Prefs = { layout: 'pyramid', ...store.get<Prefs>('prefs') };
  const stats: Stats = store.get<Stats>('stats') ?? {};
  const saved = store.get<Saved>('save');

  const layoutById = (id: string) => LAYOUTS.find((l) => l.id === id) ?? LAYOUTS[0];
  let layout = layoutById(saved?.layout ?? prefs.layout);
  let g: Geometry = geometry(layout.positions);
  let faces: number[] =
    saved && saved.faces.length === layout.positions.length ? saved.faces : deal(g).faces;
  let history: number[][] = saved?.history ?? [];
  let elapsedMs = saved?.elapsedMs ?? 0;
  let won = saved?.won ?? false;
  let counted = saved?.counted ?? false;
  let selected = -1;
  let runningSince: number | null = null;

  // ----- toolbar: tiles left · face · time -----
  const leftC = counter(3);
  const timeC = counter(3);
  const face = iconButton(ICONS.smile, 'New game', () => newGame(), 'face-btn');
  host.toolbar.append(leftC.el, face, timeC.el);

  // ----- board -----
  const boardEl = h('div.mj-board');
  host.area.append(boardEl);
  const overlay = h('div.overlay');
  overlay.hidden = true;
  host.area.append(overlay);
  let tileEls: HTMLElement[] = [];

  // ----- bottom: layout   shuffle · hint · undo -----
  const layoutBtn = iconButton(layoutIcon(layoutById(prefs.layout)), 'Layout', cycleLayout, 'mj-layout');
  const shuffleBtn = iconButton(SHUFFLE, 'Shuffle', doShuffle);
  const hintBtn = iconButton(ICONS.hint, 'Hint', hint);
  const undoBtn = iconButton(ICONS.undo, 'Undo', undo);
  host.bottom.classList.add('mj-bottom');
  host.bottom.append(layoutBtn, h('div.mj-group', {}, shuffleBtn, hintBtn, undoBtn));

  // ----- timer -----
  const elapsed = () => elapsedMs + (runningSince == null ? 0 : performance.now() - runningSince);
  function syncTimer() {
    const run = history.length > 0 && !won && document.visibilityState === 'visible';
    if (run && runningSince == null) runningSince = performance.now();
    if (!run && runningSince != null) { elapsedMs = elapsed(); runningSince = null; }
  }
  const tick = window.setInterval(() => timeC.set(Math.floor(elapsed() / 1000)), 250);

  function save() {
    if (runningSince != null) { elapsedMs = elapsed(); runningSince = performance.now(); }
    store.set('save', { layout: layout.id, faces, history: history.slice(-HISTORY_CAP), elapsedMs, won, counted } satisfies Saved);
  }

  // ----- game flow -----
  function newGame() {
    layout = layoutById(prefs.layout);
    g = geometry(layout.positions);
    faces = deal(g).faces;
    history = [];
    elapsedMs = 0;
    runningSince = null;
    won = false;
    counted = false;
    selected = -1;
    build();
    save();
    render();
  }

  function cycleLayout() {
    const i = LAYOUTS.findIndex((l) => l.id === prefs.layout);
    prefs.layout = LAYOUTS[(i + 1) % LAYOUTS.length].id;
    store.set('prefs', prefs);
    layoutBtn.innerHTML = layoutIcon(layoutById(prefs.layout));
    // Switches at once on an untouched board, otherwise from the next game.
    if (!history.length) newGame();
  }

  function removePair(a: number, b: number) {
    history.push(faces.slice());
    if (!counted) {
      counted = true;
      const s = (stats[layout.id] ??= { played: 0, won: 0 });
      s.played++;
      store.set('stats', stats);
    }
    faces = faces.slice();
    faces[a] = EMPTY;
    faces[b] = EMPTY;
    selected = -1;
    if (faces.every((f) => f === EMPTY)) {
      won = true;
      syncTimer();
      const secs = Math.floor(elapsed() / 1000);
      const s = stats[layout.id];
      s.won++;
      if (s.best == null || secs < s.best) s.best = secs;
      store.set('stats', stats);
    }
    syncTimer();
    save();
    render();
  }

  function doShuffle() {
    if (won || faces.every((f) => f === EMPTY)) return;
    history.push(faces.slice());
    faces = reshuffle(g, faces);
    selected = -1;
    syncTimer();
    save();
    render();
  }

  function hint() {
    const pair = findPair(g, faces);
    if (!pair) { shuffleBtn.classList.add('pulse'); return; }
    for (const i of pair) {
      const el = tileEls[i];
      el.classList.remove('hint');
      void el.offsetWidth; // restart the animation
      el.classList.add('hint');
    }
  }

  function undo() {
    const prev = history.pop();
    if (!prev) return;
    faces = prev;
    won = false;
    selected = -1;
    syncTimer();
    save();
    render();
  }

  // ----- layout & rendering -----
  function build() {
    tileEls = layout.positions.map((_, i) => {
      const el = h('div.mj-tile', { 'data-i': String(i) });
      return el;
    });
    boardEl.replaceChildren(...tileEls);
    place();
  }

  function place() {
    const W = host.area.clientWidth;
    const H = host.area.clientHeight;
    const pos = layout.positions;
    const maxX = Math.max(...pos.map((p) => p.x)) + 2;
    const maxY = Math.max(...pos.map((p) => p.y)) + 2;
    const maxZ = Math.max(...pos.map((p) => p.z));
    const depthK = 0.12;
    const aspect = 1.3;
    const pad = 12;
    const w = Math.floor(Math.min(
      (W - pad) / (maxX / 2 + maxZ * depthK + 0.15),
      (H - pad) / ((maxY / 2) * aspect + maxZ * depthK + 0.15),
    ));
    const hgt = Math.round(w * aspect);
    const d = Math.max(2, Math.round(w * depthK));
    const boardW = (maxX / 2) * w + maxZ * d;
    const boardH = (maxY / 2) * hgt + maxZ * d;
    const ox = Math.round((W - boardW) / 2) + maxZ * d;
    const oy = Math.round((H - boardH) / 2) + maxZ * d;
    boardEl.style.setProperty('--tw', `${w}px`);
    boardEl.style.setProperty('--th', `${hgt}px`);
    boardEl.style.setProperty('--edge', `${Math.max(2, Math.round(w * 0.1))}px`);
    pos.forEach((p, i) => {
      const el = tileEls[i];
      el.style.left = `${ox + (p.x / 2) * w - p.z * d}px`;
      el.style.top = `${oy + (p.y / 2) * hgt - p.z * d}px`;
      el.style.zIndex = String(p.z * 10000 + p.y * 100 + p.x);
    });
  }

  function render() {
    const present = (i: number) => faces[i] !== EMPTY;
    faces.forEach((f, i) => {
      const el = tileEls[i];
      if (f === EMPTY) {
        el.hidden = true;
        el.classList.remove('sel', 'hint', 'nope');
        return;
      }
      el.hidden = false;
      if (el.dataset.face !== String(f)) {
        el.dataset.face = String(f);
        el.innerHTML = FACE_SVGS[f];
      }
      el.classList.toggle('blocked', !isFree(g, present, i));
      el.classList.toggle('sel', i === selected);
    });
    const left = faces.filter((f) => f !== EMPTY).length;
    leftC.set(left);
    timeC.set(Math.floor(elapsed() / 1000));
    undoBtn.disabled = !history.length;
    const stuck = !won && left > 0 && !findPair(g, faces);
    shuffleBtn.classList.toggle('pulse', stuck);
    hintBtn.disabled = won || stuck;
    face.innerHTML = won ? ICONS.cool : stuck ? ICONS.oh : ICONS.smile;

    overlay.replaceChildren();
    overlay.hidden = !won;
    if (won) {
      const big = h('div.overlay-face');
      big.innerHTML = ICONS.cool;
      overlay.append(big, h('div.overlay-buttons', {}, iconButton(ICONS.smile, 'New game', newGame)));
    }
  }

  // ----- input -----
  const onDown = (e: PointerEvent) => {
    const el = (e.target as Element).closest<HTMLElement>('.mj-tile');
    if (!el || won) return;
    const i = Number(el.dataset.i);
    if (faces[i] === EMPTY) return;
    const present = (k: number) => faces[k] !== EMPTY;
    if (!isFree(g, present, i)) {
      el.classList.remove('nope');
      void el.offsetWidth;
      el.classList.add('nope');
      return;
    }
    if (selected === i) selected = -1;
    else if (selected >= 0 && matches(faces[selected], faces[i])) { removePair(selected, i); return; }
    else selected = i;
    render();
  };
  const onVisibility = () => { syncTimer(); save(); };
  const ro = new ResizeObserver(() => place());

  boardEl.addEventListener('pointerdown', onDown);
  document.addEventListener('visibilitychange', onVisibility);
  ro.observe(host.area);

  layoutBtn.innerHTML = layoutIcon(layoutById(prefs.layout));
  build();
  syncTimer();
  save();
  render();

  return {
    destroy() {
      clearInterval(tick);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      if (runningSince != null) { elapsedMs = elapsed(); runningSince = null; }
      store.set('save', { layout: layout.id, faces, history: history.slice(-HISTORY_CAP), elapsedMs, won, counted } satisfies Saved);
    },
  };
}
