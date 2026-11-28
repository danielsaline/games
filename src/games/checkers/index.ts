import type { GameDef, GameHost, GameInstance } from '../../shell/types';
import type { Store } from '../../shell/storage';
import { capture, h, iconButton } from '../../ui/dom';
import { ICONS, tierIcon } from '../../ui/icons';
import { pixelSvg } from '../../ui/pixel';
import { counter } from '../../ui/segment';
import type { Level } from './ai';
import {
  applyMove, BLACK, colOf, isDark, isKing, legalMoves, newGame, outcome, RED, rowOf, sideOf,
  type Move, type Outcome, type Side, type State,
} from './logic';
import './style.css';

interface Saved {
  state: State;
  /** Positions to return to on undo (taken before each of your moves, and before a new game). */
  history: State[];
  /** Your side for this game. */
  you: Side;
  level: Level;
  /** The result has been added to stats. */
  counted: boolean;
}

interface Prefs {
  level: Level;
  you: Side;
}

type Record3 = { w: number; l: number; d: number };
type Stats = Partial<Record<Level, Record3>>;

const HISTORY_CAP = 200;
const HOP_MS = 130;
const MIN_THINK_MS = 350;

// ----- pixel pieces -----
function disc(fill: string, hi: string, lo: string, king: boolean): string {
  const N = 14;
  const g: string[][] = [];
  for (let y = 0; y < N; y++) {
    const row: string[] = [];
    for (let x = 0; x < N; x++) {
      const d = Math.hypot(x - 6.5, y - 6.5);
      if (d > 6.6) row.push('.');
      else if (d > 5.6) row.push('k');
      else if (d > 3.6 && x + y < 11) row.push(hi);
      else if (d > 3.6 && x + y > 15) row.push(lo);
      else row.push(fill);
    }
    g.push(row);
  }
  if (king) {
    const crown = ['y.y.y', 'yyyyy', 'yyyyy'];
    crown.forEach((r, dy) => r.split('').forEach((ch, dx) => { if (ch !== '.') g[5 + dy][4 + dx + 1] = ch; }));
    for (let dx = 0; dx < 7; dx++) { g[4][4 + dx] = g[4][4 + dx] === 'y' ? 'y' : g[4][4 + dx]; }
  }
  return pixelSvg(g.map((r) => r.join('')));
}

const PIECES: Record<string, string> = {
  [BLACK]: disc('k', 'd', 'k', false),
  [2 * BLACK]: disc('k', 'd', 'k', true),
  [RED]: disc('r', 'q', 'm', false),
  [2 * RED]: disc('r', 'q', 'm', true),
};

const icon = (() => {
  const g: string[][] = Array.from({ length: 15 }, (_, y) =>
    Array.from({ length: 15 }, (_, x) => ((Math.floor(x / 5) + Math.floor(y / 5)) % 2 ? 'd' : 's')),
  );
  const dot = (cx: number, cy: number, f: string) => {
    for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 2; x <= cx + 2; x++) {
      if (Math.abs(x - cx) + Math.abs(y - cy) <= 3) g[y][x] = Math.abs(x - cx) + Math.abs(y - cy) === 3 ? 'k' : f;
    }
  };
  dot(7, 2, 'k');
  dot(2, 7, 'r');
  dot(12, 12, 'r');
  return pixelSvg(g.map((r) => r.join('')));
})();

export const checkers: GameDef = {
  id: 'checkers',
  name: 'Checkers',
  icon,
  inProgress(store: Store) {
    const s = store.get<Saved>('save');
    return !!s && s.history.length > 0 && !outcome(s.state);
  },
  mount,
  stats(store) {
    const s = store.get<Stats>('stats') ?? {};
    return ([1, 2, 3] as Level[]).map((l) => {
      const r = s[l] ?? { w: 0, l: 0, d: 0 };
      return {
        icon: tierIcon(l),
        chips: [{ icon: ICONS.cool, value: r.w }, { icon: ICONS.dead, value: r.l }, { icon: ICONS.oh, value: r.d }],
      };
    });
  },
};

function mount(host: GameHost): GameInstance {
  const { store } = host;
  const prefs: Prefs = { level: 2, you: RED, ...store.get<Prefs>('prefs') };
  const stats: Stats = store.get<Stats>('stats') ?? {};
  const saved = store.get<Saved>('save');

  let state: State = saved?.state ?? newGame();
  let history: State[] = saved?.history ?? [];
  let you: Side = saved?.you ?? prefs.you;
  let level: Level = saved?.level ?? prefs.level;
  let counted = saved?.counted ?? false;
  let selected = -1;
  let lastMove: Move | null = null;
  let thinking = false;
  let animating = false;
  let aiToken = 0;
  let worker: Worker | null = null;

  // ----- toolbar: your pieces · face · their pieces -----
  const youC = counter(2);
  const themC = counter(2);
  const youIcon = h('span.ck-mini');
  const themIcon = h('span.ck-mini');
  const face = iconButton(ICONS.smile, 'New game', () => startNew(), 'face-btn');
  host.toolbar.append(h('div.ck-count', {}, youIcon, youC.el), face, h('div.ck-count', {}, themC.el, themIcon));

  // ----- board -----
  const squares: HTMLElement[] = Array.from({ length: 64 }, () => h('div.ck-sq'));
  const board = h('div.ck-board.well', {}, ...squares);
  const animLayer = h('div.ck-anim');
  board.append(animLayer);
  const overlay = h('div.overlay');
  overlay.hidden = true;
  host.area.append(board, overlay);

  // ----- bottom: level · colour   undo -----
  const levelBtn = iconButton(tierIcon(prefs.level), 'Difficulty', () => {
    prefs.level = ((prefs.level % 3) + 1) as Level;
    applyPrefs();
  });
  const colourBtn = iconButton(PIECES[prefs.you], 'Your colour', () => {
    prefs.you = -prefs.you as Side;
    applyPrefs();
  });
  const undoBtn = iconButton(ICONS.undo, 'Undo', undo);
  host.bottom.classList.add('ck-bottom');
  host.bottom.append(h('div.ck-group', {}, levelBtn, colourBtn), undoBtn);

  // ----- geometry: your pieces are always at the bottom -----
  const flip = () => you === BLACK;
  const viewIndex = (sq: number) => (flip() ? 63 - sq : sq);
  const squareAt = (clientX: number, clientY: number) => {
    const r = board.getBoundingClientRect();
    const pad = 4;
    const size = (r.width - 2 * pad) / 8;
    const c = Math.floor((clientX - r.left - pad) / size);
    const rr = Math.floor((clientY - r.top - pad) / size);
    if (c < 0 || c > 7 || rr < 0 || rr > 7) return -1;
    return viewIndex(rr * 8 + c);
  };

  // ----- persistence -----
  function save() {
    store.set('save', { state, history: history.slice(-HISTORY_CAP), you, level, counted } satisfies Saved);
  }

  function applyPrefs() {
    store.set('prefs', prefs);
    levelBtn.innerHTML = tierIcon(prefs.level);
    colourBtn.innerHTML = PIECES[prefs.you];
    // Settings take effect at once before your first move, otherwise next game.
    if (!history.length) startNew(false);
  }

  function startNew(undoable = true) {
    cancelAi();
    if (undoable && history.length) history.push(state);
    else if (!undoable) history = [];
    state = newGame();
    you = prefs.you;
    level = prefs.level;
    counted = false;
    selected = -1;
    lastMove = null;
    save();
    render();
    maybeAi();
  }

  function undo() {
    if (animating) return;
    const prev = history.pop();
    if (!prev) return;
    cancelAi();
    state = prev;
    selected = -1;
    lastMove = null;
    counted = false;
    save();
    render();
    maybeAi();
  }

  // ----- computer -----
  function getWorker() {
    if (!worker) worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    return worker;
  }

  function cancelAi() {
    aiToken++;
    thinking = false;
  }

  function maybeAi() {
    if (state.turn === you || outcome(state) || thinking) return;
    thinking = true;
    render();
    const token = ++aiToken;
    const started = performance.now();
    const w = getWorker();
    const onMsg = (e: MessageEvent<{ id: number; move: Move | null }>) => {
      if (e.data.id !== token) return;
      w.removeEventListener('message', onMsg);
      const wait = Math.max(0, MIN_THINK_MS - (performance.now() - started));
      window.setTimeout(() => {
        if (token !== aiToken) return;
        thinking = false;
        if (e.data.move) play(e.data.move);
        else render();
      }, wait);
    };
    w.addEventListener('message', onMsg);
    w.postMessage({ id: token, state, level });
  }

  // ----- moving -----
  function play(m: Move) {
    animating = true;
    selected = -1;
    animate(m, () => {
      animating = false;
      state = applyMove(state, m);
      lastMove = m;
      finishIfOver();
      save();
      render();
      maybeAi();
    });
  }

  function playerMove(m: Move) {
    history.push(state);
    play(m);
  }

  function finishIfOver() {
    const o = outcome(state);
    if (!o || counted) return;
    counted = true;
    const rec = stats[level] ?? { w: 0, l: 0, d: 0 };
    if ('draw' in o) rec.d++;
    else if (o.winner === you) rec.w++;
    else rec.l++;
    stats[level] = rec;
    store.set('stats', stats);
  }

  /** Hops the moving piece along its path, removing captured pieces as it passes. */
  function animate(m: Move, done: () => void) {
    const fromEl = squares[viewIndex(m.path[0])].querySelector<HTMLElement>('.ck-piece');
    if (!fromEl || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { done(); return; }
    const ghost = fromEl.cloneNode(true) as HTMLElement;
    ghost.classList.add('ghost');
    fromEl.style.visibility = 'hidden';
    const placeGhost = (sq: number) => {
      const v = viewIndex(sq);
      ghost.style.transform = `translate(${(v & 7) * 100}%, ${(v >> 3) * 100}%)`;
    };
    placeGhost(m.path[0]);
    animLayer.append(ghost);
    let i = 1;
    const hop = () => {
      if (i >= m.path.length) {
        window.setTimeout(() => { ghost.remove(); done(); }, HOP_MS);
        return;
      }
      placeGhost(m.path[i]);
      const cap = m.captures[i - 1];
      if (cap != null) {
        window.setTimeout(() => {
          const el = squares[viewIndex(cap)].querySelector<HTMLElement>('.ck-piece');
          if (el) el.style.visibility = 'hidden';
        }, HOP_MS / 2);
      }
      i++;
      window.setTimeout(hop, HOP_MS);
    };
    // A timer rather than requestAnimationFrame, which pauses while the page is hidden.
    window.setTimeout(hop, 16);
  }

  // ----- rendering -----
  function movesFrom(sq: number): Move[] {
    return legalMoves(state).filter((m) => m.path[0] === sq);
  }

  function render() {
    const over = outcome(state);
    const yourTurn = state.turn === you && !over && !thinking && !animating;
    const dests = new Set(selected >= 0 ? movesFrom(selected).map((m) => m.path[m.path.length - 1]) : []);
    const lastSquares = new Set(lastMove ? [lastMove.path[0], lastMove.path[lastMove.path.length - 1]] : []);

    for (let v = 0; v < 64; v++) {
      const sq = viewIndex(v);
      const el = squares[v];
      const cls = ['ck-sq', isDark(sq) ? 'dark' : 'light'];
      if (sq === selected) cls.push('sel');
      if (dests.has(sq)) cls.push('dest');
      if (lastSquares.has(sq)) cls.push('last');
      el.className = cls.join(' ');
      const piece = state.board[sq];
      if (piece) {
        const p = h('div.ck-piece');
        p.innerHTML = PIECES[piece];
        el.replaceChildren(p);
      } else {
        el.replaceChildren();
      }
    }

    const count = (side: Side) => state.board.filter((x) => sideOf(x) === side).length;
    youC.set(count(you));
    themC.set(count(-you as Side));
    youIcon.innerHTML = PIECES[you];
    themIcon.innerHTML = PIECES[-you];
    undoBtn.disabled = !history.length || animating;
    face.innerHTML = over
      ? ('draw' in over ? ICONS.oh : over.winner === you ? ICONS.cool : ICONS.dead)
      : thinking ? ICONS.oh : ICONS.smile;
    board.classList.toggle('waiting', !yourTurn);
    renderOverlay(over);
  }

  function renderOverlay(over: Outcome) {
    overlay.replaceChildren();
    overlay.hidden = !over;
    if (!over) return;
    const big = h('div.overlay-face');
    big.innerHTML = 'draw' in over ? ICONS.oh : over.winner === you ? ICONS.cool : ICONS.dead;
    const buttons = h('div.overlay-buttons');
    if (history.length && !('winner' in over && over.winner === you)) buttons.append(iconButton(ICONS.undo, 'Undo', undo));
    buttons.append(iconButton(ICONS.smile, 'New game', () => startNew()));
    overlay.append(big, buttons);
  }

  function flashMovable() {
    const from = new Set(legalMoves(state).map((m) => m.path[0]));
    from.forEach((sq) => squares[viewIndex(sq)].classList.add('hintpulse'));
    window.setTimeout(() => squares.forEach((s) => s.classList.remove('hintpulse')), 700);
  }

  // ----- input: tap a piece then a square, or drag -----
  let drag: { id: number; sq: number; x: number; y: number; el: HTMLElement | null; moved: boolean } | null = null;

  const canAct = () => state.turn === you && !outcome(state) && !thinking && !animating;

  const onDown = (e: PointerEvent) => {
    if (!canAct() || drag) return;
    const sq = squareAt(e.clientX, e.clientY);
    if (sq < 0) return;
    const el = squares[viewIndex(sq)].querySelector<HTMLElement>('.ck-piece');
    drag = { id: e.pointerId, sq, x: e.clientX, y: e.clientY, el, moved: false };
    if (sideOf(state.board[sq]) === you && movesFrom(sq).length) {
      selected = sq;
      render();
      drag.el = squares[viewIndex(sq)].querySelector<HTMLElement>('.ck-piece');
      capture(board, e.pointerId);
    }
  };
  const onMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id || selected !== drag.sq || !drag.el) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    drag.moved = true;
    drag.el.classList.add('dragging');
    drag.el.style.transform = `translate(${dx}px, ${dy}px)`;
  };
  const onUp = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    const target = d.moved ? squareAt(e.clientX, e.clientY) : d.sq;
    if (d.el) { d.el.classList.remove('dragging'); d.el.style.transform = ''; }

    if (selected >= 0 && target !== selected) {
      const options = movesFrom(selected).filter((m) => m.path[m.path.length - 1] === target);
      if (options.length) {
        options.sort((a, b) => b.captures.length - a.captures.length);
        playerMove(options[0]);
        return;
      }
    }
    if (!d.moved && target >= 0 && sideOf(state.board[target]) === you && !movesFrom(target).length) {
      selected = -1;
      render();
      flashMovable();
      return;
    }
    if (d.moved || !(target >= 0 && target === selected)) {
      if (!(target >= 0 && sideOf(state.board[target]) === you && movesFrom(target).length)) selected = -1;
    }
    render();
  };
  const onCancel = () => {
    if (drag?.el) { drag.el.classList.remove('dragging'); drag.el.style.transform = ''; }
    drag = null;
  };

  board.addEventListener('pointerdown', onDown);
  board.addEventListener('pointermove', onMove);
  board.addEventListener('pointerup', onUp);
  board.addEventListener('pointercancel', onCancel);

  levelBtn.innerHTML = tierIcon(prefs.level);
  render();
  maybeAi();

  return {
    destroy() {
      cancelAi();
      worker?.terminate();
      save();
    },
  };
}

// Silence unused-import checks for helpers kept for readability.
void isKing; void rowOf; void colOf;
