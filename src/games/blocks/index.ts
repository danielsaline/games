import type { GameDef, GameHost, GameInstance } from '../../shell/types';
import type { Store } from '../../shell/storage';
import { capture, h, iconButton } from '../../ui/dom';
import { ICONS, tierIcon } from '../../ui/icons';
import { pixelSvg } from '../../ui/pixel';
import { counter } from '../../ui/segment';
import { EXIT_ROW, N, isSolved, parse, range, solve, type Block, type Move, type Pos } from './logic';
import PACK from './puzzles.json';
import './style.css';

/** Four tiers of [puzzle string, par] sorted by par. */
const TIERS = PACK as [string, number][][];
const ALL = TIERS.flat();
const TIER_START = TIERS.map((_, t) => TIERS.slice(0, t).reduce((n, tier) => n + tier.length, 0));
const tierOf = (index: number) => TIER_START.findLastIndex((start) => index >= start);

interface Saved {
  index: number;
  pos: Pos;
  moves: number;
  history: Pos[];
}

interface Progress {
  /** Fewest moves used per solved puzzle, keyed by puzzle index. */
  solved: Record<number, number>;
}

const icon = (() => {
  const g: string[][] = Array.from({ length: 15 }, (_, y) =>
    Array.from({ length: 15 }, (_, x) => (y === 0 || x === 0 || y === 14 || x === 14 ? 'k' : 'd')),
  );
  const fill = (x0: number, y0: number, x1: number, y1: number, face: string, edge: string) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y][x] = y === y1 || x === x1 ? edge : face;
  };
  for (let y = 6; y <= 8; y++) g[y][14] = 'd'; // exit gap
  fill(2, 6, 7, 8, 'r', 'm'); // target
  fill(9, 2, 11, 10, 'g', 'k'); // vertical blocker
  fill(2, 10, 7, 12, 'g', 'k'); // horizontal block
  fill(2, 2, 7, 4, 'g', 'k');
  return pixelSvg(g.map((r) => r.join('')));
})();

export const blocks: GameDef = {
  id: 'blocks',
  name: 'Block puzzle',
  icon,
  inProgress(store: Store) {
    const s = store.get<Saved>('save');
    return !!s && s.moves > 0;
  },
  mount,
  stats(store) {
    const p = store.get<Progress>('progress') ?? { solved: {} };
    const ids = Object.keys(p.solved).map(Number);
    return [
      { icon: ICONS.check, chips: [{ value: ids.length, digits: 4 }] },
      { icon: ICONS.star, chips: [{ value: ids.filter((i) => p.solved[i] <= ALL[i][1]).length, digits: 4 }] },
    ];
  },
};

function mount(host: GameHost): GameInstance {
  const { store } = host;
  const progress: Progress = store.get<Progress>('progress') ?? { solved: {} };

  let index = 0;
  let puzzle: { blocks: Block[]; start: Pos } = { blocks: [], start: [] };
  let pos: Pos = [];
  let moves = 0;
  let history: Pos[] = [];
  let solved = false;
  let hintPath: { from: string; path: Move[] } | null = null;

  // ----- toolbar: moves · face (restart) · par -----
  const movesC = counter(3);
  const parC = counter(3);
  const face = iconButton(ICONS.smile, 'Restart puzzle', () => loadPuzzle(index, false), 'face-btn');
  const star = h('span.bk-star');
  star.innerHTML = ICONS.star;
  host.toolbar.append(movesC.el, face, h('div.bk-par', {}, star, parC.el));

  // ----- board -----
  const grid = h('div.bk-grid');
  const exit = h('div.bk-exit');
  exit.style.setProperty('--row', String(EXIT_ROW));
  const board = h('div.bk-board.well', {}, grid, exit);
  const overlay = h('div.overlay');
  overlay.hidden = true;
  host.area.append(board, overlay);

  // ----- bottom: prev · number (opens picker) · next   undo · hint -----
  const numC = counter(4);
  const numBtn = h('button.btn.bk-num', { type: 'button', 'aria-label': 'Choose puzzle' }, numC.el);
  numBtn.addEventListener('click', () => openPicker());
  const prevBtn = iconButton(ICONS.left, 'Previous puzzle', () => go(index - 1));
  const nextBtn = iconButton(ICONS.play, 'Next puzzle', () => go(index + 1));
  const undoBtn = iconButton(ICONS.undo, 'Undo', undo);
  const hintBtn = iconButton(ICONS.hint, 'Hint', hint);
  host.bottom.classList.add('bk-bottom');
  host.bottom.append(h('div.bk-group', {}, prevBtn, numBtn, nextBtn), h('div.bk-group', {}, undoBtn, hintBtn));

  // ----- puzzle state -----
  function loadPuzzle(i: number, restore: boolean) {
    index = Math.max(0, Math.min(ALL.length - 1, i));
    const parsed = parse(ALL[index][0]);
    puzzle = { blocks: parsed.blocks, start: parsed.pos };
    const saved = restore ? store.get<Saved>('save') : null;
    if (saved && saved.index === index && saved.pos.length === parsed.pos.length) {
      pos = saved.pos;
      moves = saved.moves;
      history = saved.history ?? [];
    } else {
      pos = parsed.pos.slice();
      moves = 0;
      history = [];
    }
    solved = isSolved(puzzle.blocks, pos);
    hintPath = null;
    buildBlocks();
    save();
    render();
  }

  function go(i: number) {
    if (i < 0 || i >= ALL.length) return;
    loadPuzzle(i, false);
  }

  function save() {
    store.set('save', { index, pos, moves, history } satisfies Saved);
  }

  function apply(block: number, to: number) {
    if (pos[block] === to) return;
    history.push(pos.slice());
    pos = pos.slice();
    pos[block] = to;
    moves++;
    place(block);
    if (isSolved(puzzle.blocks, pos)) win();
    save();
    render();
  }

  function undo() {
    if (!history.length || solved) return;
    pos = history.pop()!;
    moves = Math.max(0, moves - 1);
    puzzle.blocks.forEach((_, i) => place(i));
    save();
    render();
  }

  function hint() {
    if (solved) return;
    const k = pos.join(',');
    if (!hintPath || hintPath.from !== k || !hintPath.path.length) {
      const path = solve(puzzle.blocks, pos);
      if (!path || !path.length) return;
      hintPath = { from: k, path };
    }
    const m = hintPath.path.shift()!;
    const el = blockEls[m.block];
    el.classList.add('hinted');
    window.setTimeout(() => el.classList.remove('hinted'), 400);
    apply(m.block, m.to);
    hintPath.from = pos.join(',');
  }

  function win() {
    solved = true;
    const prev = progress.solved[index];
    if (prev == null || moves < prev) {
      progress.solved[index] = moves;
      store.set('progress', progress);
    }
    // Slide the target out through the exit.
    blockEls[0].style.setProperty('--x', String(N + 0.25));
    blockEls[0].classList.add('leaving');
  }

  // ----- rendering -----
  let blockEls: HTMLElement[] = [];

  function buildBlocks() {
    blockEls = puzzle.blocks.map((b, i) => {
      const el = h('div.bk-block', { 'data-b': String(i) });
      el.classList.add(b.h ? 'hz' : 'vt');
      if (i === 0) el.classList.add('target');
      el.style.setProperty('--w', String(b.h ? b.len : 1));
      el.style.setProperty('--h', String(b.h ? 1 : b.len));
      return el;
    });
    grid.replaceChildren(...blockEls);
    puzzle.blocks.forEach((_, i) => place(i));
    if (solved) win();
  }

  function place(i: number) {
    const b = puzzle.blocks[i];
    const el = blockEls[i];
    el.style.setProperty('--x', String(b.h ? pos[i] : b.c));
    el.style.setProperty('--y', String(b.h ? b.r : pos[i]));
    el.classList.remove('leaving');
  }

  function render() {
    const par = ALL[index][1];
    movesC.set(moves);
    parC.set(par);
    numC.set(index + 1);
    prevBtn.disabled = index === 0;
    nextBtn.disabled = index === ALL.length - 1;
    undoBtn.disabled = solved || !history.length;
    hintBtn.disabled = solved;
    face.innerHTML = solved ? ICONS.cool : ICONS.smile;
    star.classList.toggle('lit', progress.solved[index] != null && progress.solved[index] <= par);

    overlay.replaceChildren();
    overlay.hidden = !solved;
    if (solved) {
      const big = h('div.overlay-face');
      big.innerHTML = moves <= par ? ICONS.star : ICONS.cool;
      const buttons = h('div.overlay-buttons',
        {},
        iconButton(ICONS.smile, 'Play again', () => loadPuzzle(index, false)),
      );
      if (index < ALL.length - 1) buttons.append(iconButton(ICONS.play, 'Next puzzle', () => go(index + 1)));
      overlay.append(big, buttons);
    }
  }

  // ----- dragging -----
  let drag: {
    i: number; id: number; start: number; from: number; lo: number; hi: number; cellPx: number; value: number;
  } | null = null;

  const onDown = (e: PointerEvent) => {
    if (drag || solved) return;
    const el = (e.target as Element).closest<HTMLElement>('.bk-block');
    if (!el) return;
    const i = Number(el.dataset.b);
    const b = puzzle.blocks[i];
    const [lo, hi] = range(puzzle.blocks, pos, i);
    drag = {
      i, id: e.pointerId, start: b.h ? e.clientX : e.clientY, from: pos[i], lo, hi,
      cellPx: grid.clientWidth / N, value: pos[i],
    };
    capture(el, e.pointerId);
    el.classList.add('dragging');
  };
  const onMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const b = puzzle.blocks[drag.i];
    const delta = ((b.h ? e.clientX : e.clientY) - drag.start) / drag.cellPx;
    drag.value = Math.max(drag.lo, Math.min(drag.hi, drag.from + delta));
    blockEls[drag.i].style.setProperty(b.h ? '--x' : '--y', String(drag.value));
  };
  const onUp = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    blockEls[d.i].classList.remove('dragging');
    const to = Math.round(d.value);
    if (to !== pos[d.i]) apply(d.i, to);
    else place(d.i);
  };

  grid.addEventListener('pointerdown', onDown);
  grid.addEventListener('pointermove', onMove);
  grid.addEventListener('pointerup', onUp);
  grid.addEventListener('pointercancel', onUp);

  // ----- picker -----
  let picker: HTMLElement | null = null;
  function openPicker() {
    let tier = tierOf(index);
    const list = h('div.bk-list');
    const tabs = TIERS.map((_, t) => iconButton(tierIcon(t + 1), `Level ${t + 1}`, () => { tier = t; fill(); }));
    const close = iconButton(ICONS.close, 'Close', closePicker, 'title-btn');
    picker = h('div.bk-picker.raised', {}, h('div.bk-tabs', {}, ...tabs, h('span.spacer'), close), list);
    host.area.append(picker);

    function fill() {
      tabs.forEach((b, t) => b.classList.toggle('on', t === tier));
      const start = TIER_START[tier];
      const items = TIERS[tier].map(([, par], k) => {
        const i = start + k;
        const best = progress.solved[i];
        const btn = h('button.bk-item', { type: 'button' }, String(i + 1));
        if (best != null) btn.classList.add(best <= par ? 'par' : 'done');
        if (i === index) btn.classList.add('current');
        btn.addEventListener('click', () => { closePicker(); go(i); });
        return btn;
      });
      list.replaceChildren(...items);
      list.querySelector('.current')?.scrollIntoView({ block: 'center' });
    }
    fill();
  }
  function closePicker() {
    picker?.remove();
    picker = null;
  }

  loadPuzzle(store.get<Saved>('save')?.index ?? 0, true);

  return {
    destroy() {
      save();
    },
  };
}
