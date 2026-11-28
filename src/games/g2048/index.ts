import type { GameDef, GameHost, GameInstance } from '../../shell/types';
import { h, iconButton } from '../../ui/dom';
import { ICONS } from '../../ui/icons';
import { pixelSvg } from '../../ui/pixel';
import { counter } from '../../ui/segment';
import { move, newGame, SIZE, type Dir, type State } from './logic';
import './style.css';

interface Saved {
  state: State;
  prev: State | null;
}

interface Stats {
  best: number;
}

const ANIM_MS = 100;

const icon = pixelSvg([
  'kkkkkkkkkkkkkkk',
  'kdddddddddddddk',
  'kdwwwwgdaaaatdk',
  'kdwwwwgdaaaatdk',
  'kdwwwwgdaaaatdk',
  'kdwwwwgdaaaatdk',
  'kdgggggdtttttdk',
  'kdddddddddddddk',
  'kdyyyyodrrrrmdk',
  'kdyyyyodrrrrmdk',
  'kdyyyyodrrrrmdk',
  'kdyyyyodrrrrmdk',
  'kdooooodmmmmmdk',
  'kdddddddddddddk',
  'kkkkkkkkkkkkkkk',
]);

export const game2048: GameDef = {
  id: '2048',
  name: '2048',
  icon,
  inProgress(store) {
    const s = store.get<Saved>('save');
    return !!s && !s.state.over && s.state.score > 0;
  },
  mount,
  stats(store) {
    return [{ icon: ICONS.crown, chips: [{ value: store.get<Stats>('stats')?.best ?? 0, digits: 6 }] }];
  },
};

function mount(host: GameHost): GameInstance {
  const { store } = host;
  const saved = store.get<Saved>('save');
  let state: State = saved?.state ?? newGame();
  let prev: State | null = saved?.prev ?? null;
  const stats: Stats = store.get<Stats>('stats') ?? { best: 0 };

  // ----- toolbar: score · face (new game) · best -----
  const score = counter(6);
  const best = counter(6);
  const face = iconButton(ICONS.smile, 'New game', () => {
    // New game is undoable instead of asking for confirmation.
    commit(newGame(), state, false);
  }, 'face-btn');
  const crown = h('span.crown');
  crown.innerHTML = ICONS.crown;
  host.toolbar.append(score.el, face, h('div.best', {}, crown, best.el));

  // ----- board -----
  const tilesLayer = h('div.g2048-tiles');
  const overlay = h('div.overlay');
  const board = h('div.g2048.well', {}, ...Array.from({ length: SIZE * SIZE }, (_, i) => {
    const cell = h('div.g2048-cell');
    cell.style.setProperty('--r', String(Math.floor(i / SIZE)));
    cell.style.setProperty('--c', String(i % SIZE));
    return cell;
  }), tilesLayer, overlay);
  host.area.append(board);

  // ----- bottom: undo -----
  const undoBtn = iconButton(ICONS.undo, 'Undo', () => {
    if (!prev) return;
    commit(prev, null, false);
  });
  host.bottom.append(undoBtn);

  // ----- rendering -----
  const els = new Map<number, HTMLElement>();
  let pending: { timer: number; els: HTMLElement[] } | null = null;

  function flushPending() {
    if (!pending) return;
    clearTimeout(pending.timer);
    pending.els.forEach((e) => e.remove());
    pending = null;
  }

  function place(el: HTMLElement, r: number, c: number) {
    el.style.setProperty('--r', String(r));
    el.style.setProperty('--c', String(c));
  }

  function makeTile(v: number, r: number, c: number, anim: '' | 'spawn' | 'merge'): HTMLElement {
    const inner = h('div.g2048-face', { 'data-v': String(Math.min(v, 8192)), 'data-len': String(String(v).length) }, String(v));
    if (anim) inner.classList.add(anim);
    const el = h('div.g2048-tile', {}, inner);
    place(el, r, c);
    return el;
  }

  function render(animate: boolean) {
    flushPending();
    if (!animate) {
      els.clear();
      tilesLayer.replaceChildren();
    }
    const leaving: HTMLElement[] = [];
    const live = new Set<number>();

    for (const t of state.tiles) {
      live.add(t.id);
      if (animate && t.from) {
        // Slide both sources into place, then swap in the merged tile.
        for (const srcId of t.from) {
          const src = els.get(srcId);
          if (src) { place(src, t.r, t.c); leaving.push(src); els.delete(srcId); }
        }
        const el = makeTile(t.v, t.r, t.c, 'merge');
        els.set(t.id, el);
        tilesLayer.append(el);
      } else if (els.has(t.id)) {
        place(els.get(t.id)!, t.r, t.c);
      } else {
        const el = makeTile(t.v, t.r, t.c, animate && t.isNew ? 'spawn' : '');
        els.set(t.id, el);
        tilesLayer.append(el);
      }
    }
    for (const [id, el] of els) {
      if (!live.has(id)) { el.remove(); els.delete(id); }
    }
    if (leaving.length) {
      pending = { els: leaving, timer: window.setTimeout(flushPending, ANIM_MS + 20) };
    }

    score.set(state.score);
    best.set(stats.best);
    undoBtn.disabled = !prev;
    const showWin = state.won && !state.keepPlaying && !state.over;
    face.innerHTML = state.over ? ICONS.dead : state.won ? ICONS.cool : ICONS.smile;
    renderOverlay(showWin);
  }

  function renderOverlay(showWin: boolean) {
    overlay.replaceChildren();
    overlay.hidden = !(showWin || state.over);
    if (overlay.hidden) return;
    const big = h('div.overlay-face');
    big.innerHTML = state.over ? ICONS.dead : ICONS.cool;
    const buttons = h('div.overlay-buttons');
    if (showWin) {
      buttons.append(iconButton(ICONS.play, 'Keep playing', () => {
        state = { ...state, keepPlaying: true };
        save();
        render(false);
      }));
    } else if (prev) {
      buttons.append(iconButton(ICONS.undo, 'Undo', () => commit(prev!, null, false)));
    }
    buttons.append(iconButton(ICONS.smile, 'New game', () => commit(newGame(), state, false)));
    overlay.append(big, buttons);
  }

  function save() {
    store.set('save', { state, prev } satisfies Saved);
  }

  function commit(next: State, newPrev: State | null, animate: boolean) {
    state = next;
    prev = newPrev;
    if (state.score > stats.best) {
      stats.best = state.score;
      store.set('stats', stats);
    }
    save();
    render(animate);
  }

  function tryMove(dir: Dir) {
    if (state.over || (state.won && !state.keepPlaying)) return;
    const next = move(state, dir);
    if (next) commit(next, state, true);
  }

  // ----- input: swipe anywhere in the play area, or arrow keys -----
  let start: { x: number; y: number; id: number } | null = null;
  const onDown = (e: PointerEvent) => {
    if ((e.target as Element).closest('button')) return;
    start = { x: e.clientX, y: e.clientY, id: e.pointerId };
  };
  const onUp = (e: PointerEvent) => {
    if (!start || e.pointerId !== start.id) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    start = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    tryMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
  };
  const onCancel = () => { start = null; };
  const KEYS: Record<string, Dir> = {
    ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right',
    w: 'up', s: 'down', a: 'left', d: 'right',
  };
  const onKey = (e: KeyboardEvent) => {
    const dir = KEYS[e.key];
    if (dir) { e.preventDefault(); tryMove(dir); }
  };

  host.area.addEventListener('pointerdown', onDown);
  host.area.addEventListener('pointerup', onUp);
  host.area.addEventListener('pointercancel', onCancel);
  window.addEventListener('keydown', onKey);

  render(false);

  return {
    destroy() {
      flushPending();
      host.area.removeEventListener('pointerdown', onDown);
      host.area.removeEventListener('pointerup', onUp);
      host.area.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKey);
    },
  };
}
