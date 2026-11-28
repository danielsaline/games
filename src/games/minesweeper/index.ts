import type { GameDef, GameHost, GameInstance } from '../../shell/types';
import type { Store } from '../../shell/storage';
import { h, iconButton } from '../../ui/dom';
import { gridIcon, ICONS } from '../../ui/icons';
import { pixelSvg } from '../../ui/pixel';
import { counter } from '../../ui/segment';
import {
  chord, create, FLAG, flagsPlaced, HIDDEN, OPEN, reveal, SIZES, toggleFlag,
  type SizeKey, type State,
} from './logic';
import './style.css';

const LONG_PRESS_MS = 350;
const MOVE_TOLERANCE = 10;
const SIZE_KEYS: SizeKey[] = ['S', 'M', 'L'];

interface Prefs {
  size: SizeKey;
  /** Zoomed in (scrollable) per size; otherwise the board is fitted to the screen. */
  zoom: Record<SizeKey, boolean>;
}

interface Stats {
  best: Partial<Record<SizeKey, number>>;
}

const icon = (() => {
  const rows: string[][] = Array.from({ length: 15 }, (_, y) =>
    Array.from({ length: 15 }, (_, x) => (y === 0 || x === 0 ? 'w' : y === 14 || x === 14 ? 'd' : 'g')),
  );
  const mine = [
    '......k......',
    '......k......',
    '..k.kkkkk.k..',
    '...kkkkkkk...',
    '..kkwwkkkkk..',
    '..kkwwkkkkk..',
    'kkkkkkkkkkkkk',
    '..kkkkkkkkk..',
    '..kkkkkkkkk..',
    '...kkkkkkk...',
    '..k.kkkkk.k..',
    '......k......',
    '......k......',
  ];
  mine.forEach((r, y) => r.split('').forEach((ch, x) => { if (ch !== '.') rows[y + 1][x + 1] = ch; }));
  return pixelSvg(rows.map((r) => r.join('')));
})();

const svgUrl = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

const saveKey = (size: SizeKey) => `save.${size}`;

export const minesweeper: GameDef = {
  id: 'minesweeper',
  name: 'Minesweeper',
  icon,
  inProgress(store: Store) {
    return SIZE_KEYS.some((k) => store.get<State>(saveKey(k))?.status === 'playing');
  },
  mount,
  stats(store) {
    const s = store.get<Stats>('stats') ?? { best: {} };
    const sizeIcons = { S: gridIcon(2, 2, 4), M: gridIcon(4, 4, 2), L: gridIcon(4, 7, 2) };
    return [{ icon: ICONS.clock, chips: SIZE_KEYS.map((k) => ({ icon: sizeIcons[k], value: s.best[k] })) }];
  },
};

function mount(host: GameHost): GameInstance {
  const { store } = host;
  const prefs: Prefs = { size: 'S', zoom: { S: false, M: true, L: true }, ...store.get<Prefs>('prefs') };
  const stats: Stats = store.get<Stats>('stats') ?? { best: {} };

  let state: State = loadOrCreate(prefs.size);
  let flagMode = false;

  // ----- timer: counts while playing and the app is visible -----
  let runningSince: number | null = null;
  const elapsed = () => state.elapsedMs + (runningSince == null ? 0 : performance.now() - runningSince);
  function syncTimer() {
    const shouldRun = state.status === 'playing' && document.visibilityState === 'visible';
    if (shouldRun && runningSince == null) runningSince = performance.now();
    if (!shouldRun && runningSince != null) {
      state.elapsedMs = elapsed();
      runningSince = null;
    }
  }
  const tick = window.setInterval(() => timer.set(Math.floor(elapsed() / 1000)), 250);

  // ----- toolbar: mines left · face · time -----
  const minesLeft = counter(3);
  const timer = counter(3);
  const face = iconButton(ICONS.smile, 'New game', () => newGame(state.size), 'face-btn');
  const record = h('span.ms-record');
  record.innerHTML = ICONS.crown;
  host.toolbar.append(minesLeft.el, face, h('div.ms-time', {}, record, timer.el));

  // ----- board -----
  const boardEl = h('div.ms-board.well');
  boardEl.style.setProperty('--mine', svgUrl(ICONS.mine));
  boardEl.style.setProperty('--flag', svgUrl(ICONS.flag));
  const scroller = h('div.ms-scroll', {}, boardEl);
  host.area.append(scroller);
  host.area.classList.add('ms-area');

  // ----- bottom: flag mode · zoom · sizes -----
  const flagBtn = iconButton(ICONS.flag, 'Flag mode', () => {
    flagMode = !flagMode;
    flagBtn.classList.toggle('on', flagMode);
    flagBtn.setAttribute('aria-pressed', String(flagMode));
  });
  const zoomBtn = iconButton(ICONS.zoom, 'Zoom', () => {
    prefs.zoom[state.size] = !prefs.zoom[state.size];
    store.set('prefs', prefs);
    layout();
  });
  const sizeBtns = {
    S: iconButton(gridIcon(2, 2, 4), 'Small board', () => switchSize('S')),
    M: iconButton(gridIcon(4, 4, 2), 'Medium board', () => switchSize('M')),
    L: iconButton(gridIcon(4, 7, 2), 'Large board', () => switchSize('L')),
  };
  host.bottom.classList.add('ms-bottom');
  host.bottom.append(
    h('div.ms-group', {}, flagBtn, zoomBtn),
    h('div.ms-group', {}, sizeBtns.S, sizeBtns.M, sizeBtns.L),
  );

  // ----- state helpers -----
  function loadOrCreate(size: SizeKey): State {
    const saved = store.get<State>(saveKey(size));
    return saved && saved.view?.length === SIZES[size].rows * SIZES[size].cols ? saved : create(size);
  }

  function save() {
    if (runningSince != null) {
      state.elapsedMs = elapsed();
      runningSince = performance.now();
    }
    store.set(saveKey(state.size), state);
  }

  function newGame(size: SizeKey) {
    runningSince = null;
    state = create(size);
    record.classList.remove('show');
    save();
    buildCells();
    render();
  }

  function switchSize(size: SizeKey) {
    if (size === state.size) return;
    syncTimerStop();
    save();
    prefs.size = size;
    store.set('prefs', prefs);
    state = loadOrCreate(size);
    record.classList.remove('show');
    buildCells();
    render();
  }

  function syncTimerStop() {
    if (runningSince != null) {
      state.elapsedMs = elapsed();
      runningSince = null;
    }
  }

  // ----- rendering -----
  let cells: HTMLElement[] = [];
  const lastClass: string[] = [];

  function buildCells() {
    boardEl.style.setProperty('--cols', String(state.cols));
    boardEl.style.setProperty('--rows', String(state.rows));
    cells = Array.from({ length: state.rows * state.cols }, (_, i) => h('div', { 'data-i': String(i) }));
    lastClass.length = 0;
    boardEl.replaceChildren(...cells);
    layout();
  }

  function layout() {
    const zoomed = state.size !== 'S' && prefs.zoom[state.size];
    scroller.classList.toggle('zoomed', zoomed);
    zoomBtn.hidden = state.size === 'S';
    zoomBtn.classList.toggle('on', zoomed);
    for (const k of SIZE_KEYS) sizeBtns[k].classList.toggle('on', k === state.size);
  }

  function cellClass(i: number): string {
    const v = state.view[i];
    const over = state.status === 'lost';
    if (over) {
      if (i === state.exploded) return 'c r m x';
      if (v === FLAG && !state.mine[i]) return 'c r m wf';
      if (v !== FLAG && state.mine[i]) return 'c r m';
    }
    if (v === FLAG) return 'c h f';
    if (v === HIDDEN) return i === pressed ? 'c p' : 'c h';
    const n = state.adj[i];
    return n ? `c r n${n}` : 'c r';
  }

  function render() {
    syncTimer();
    for (let i = 0; i < cells.length; i++) {
      const cls = cellClass(i);
      if (lastClass[i] === cls) continue;
      lastClass[i] = cls;
      cells[i].className = cls;
      const n = state.view[i] === OPEN && !state.mine[i] ? state.adj[i] : 0;
      cells[i].textContent = n ? String(n) : '';
    }
    minesLeft.set(state.mines - flagsPlaced(state));
    timer.set(Math.floor(elapsed() / 1000));
    face.innerHTML =
      state.status === 'lost' ? ICONS.dead
      : state.status === 'won' ? ICONS.cool
      : pressed >= 0 ? ICONS.oh
      : ICONS.smile;
  }

  function finishIfOver() {
    if (state.status !== 'won') return;
    syncTimer();
    const secs = Math.floor(state.elapsedMs / 1000);
    const best = stats.best[state.size];
    if (best == null || secs < best) {
      stats.best[state.size] = secs;
      store.set('stats', stats);
      record.classList.add('show');
    }
  }

  // ----- actions -----
  function primary(i: number) {
    const changed = flagMode ? flagOrChord(i) : openOrChord(i);
    if (changed) after();
  }
  function secondary(i: number) {
    const changed = flagMode ? openOrChord(i) : toggleFlag(state, i);
    if (changed) after();
  }
  function openOrChord(i: number) {
    return state.view[i] === OPEN ? chord(state, i) : reveal(state, i);
  }
  function flagOrChord(i: number) {
    return state.view[i] === OPEN ? chord(state, i) : toggleFlag(state, i);
  }
  function after() {
    render();
    finishIfOver();
    save();
  }

  // ----- input: tap / long-press on cells (delegated) -----
  let pressed = -1;
  let press: { i: number; id: number; x: number; y: number; timer: number; fired: boolean } | null = null;

  const cellAt = (e: Event) => {
    const el = (e.target as Element).closest('[data-i]');
    return el ? Number(el.getAttribute('data-i')) : -1;
  };

  function cancelPress() {
    if (press) clearTimeout(press.timer);
    press = null;
    if (pressed >= 0) { pressed = -1; render(); }
  }

  const onDown = (e: PointerEvent) => {
    if (press || state.status === 'won' || state.status === 'lost') return;
    const i = cellAt(e);
    if (i < 0) return;
    const p = {
      i, id: e.pointerId, x: e.clientX, y: e.clientY, fired: false,
      timer: window.setTimeout(() => {
        p.fired = true;
        pressed = -1;
        secondary(i);
        if (press === p) render();
      }, LONG_PRESS_MS),
    };
    press = p;
    if (state.view[i] === HIDDEN && !flagMode) pressed = i;
    render();
  };
  const onMove = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return;
    if (Math.hypot(e.clientX - press.x, e.clientY - press.y) > MOVE_TOLERANCE) cancelPress();
  };
  const onUp = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return;
    const p = press;
    clearTimeout(p.timer);
    press = null;
    pressed = -1;
    if (!p.fired) primary(p.i);
    else render();
  };
  const onVisibility = () => { syncTimer(); save(); };

  boardEl.addEventListener('pointerdown', onDown);
  boardEl.addEventListener('pointermove', onMove);
  boardEl.addEventListener('pointerup', onUp);
  boardEl.addEventListener('pointercancel', cancelPress);
  scroller.addEventListener('scroll', cancelPress, { passive: true });
  document.addEventListener('visibilitychange', onVisibility);

  buildCells();
  render();

  return {
    destroy() {
      cancelPress();
      clearInterval(tick);
      syncTimerStop();
      store.set(saveKey(state.size), state);
      document.removeEventListener('visibilitychange', onVisibility);
      host.area.classList.remove('ms-area');
    },
  };
}
