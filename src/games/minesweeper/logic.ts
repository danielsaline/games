// Pure Minesweeper rules: no DOM. State is plain arrays so it saves as JSON.

export type SizeKey = 'S' | 'M' | 'L';

/** Portrait-friendly sizes: expert is 16 wide by 30 tall. */
export const SIZES: Record<SizeKey, { rows: number; cols: number; mines: number }> = {
  S: { rows: 9, cols: 9, mines: 10 },
  M: { rows: 16, cols: 16, mines: 40 },
  L: { rows: 30, cols: 16, mines: 99 },
};

export const HIDDEN = 0;
export const OPEN = 1;
export const FLAG = 2;

export type Status = 'ready' | 'playing' | 'won' | 'lost';

export interface State {
  size: SizeKey;
  rows: number;
  cols: number;
  mines: number;
  /** 1 where there is a mine. Empty until the first reveal. */
  mine: number[];
  /** Neighbouring mine count per cell. */
  adj: number[];
  /** HIDDEN / OPEN / FLAG per cell. */
  view: number[];
  status: Status;
  /** Cell of the mine that ended the game, or -1. */
  exploded: number;
  elapsedMs: number;
}

export type Rng = () => number;

export function create(size: SizeKey): State {
  const { rows, cols, mines } = SIZES[size];
  const n = rows * cols;
  return {
    size, rows, cols, mines,
    mine: Array(n).fill(0),
    adj: Array(n).fill(0),
    view: Array(n).fill(HIDDEN),
    status: 'ready',
    exploded: -1,
    elapsedMs: 0,
  };
}

export function neighbors(s: State, i: number): number[] {
  const r = Math.floor(i / s.cols);
  const c = i % s.cols;
  const out: number[] = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      const rr = r + dr;
      const cc = c + dc;
      if (rr >= 0 && rr < s.rows && cc >= 0 && cc < s.cols) out.push(rr * s.cols + cc);
    }
  }
  return out;
}

/** Places mines anywhere except the first-tapped cell and its neighbours. */
export function placeMines(s: State, safe: number, rng: Rng): void {
  const banned = new Set([safe, ...neighbors(s, safe)]);
  const pool: number[] = [];
  for (let i = 0; i < s.mine.length; i++) if (!banned.has(i)) pool.push(i);
  // Partial Fisher–Yates: the first `mines` entries become mines.
  for (let k = 0; k < s.mines; k++) {
    const j = k + Math.floor(rng() * (pool.length - k));
    [pool[k], pool[j]] = [pool[j], pool[k]];
    s.mine[pool[k]] = 1;
  }
  for (let i = 0; i < s.mine.length; i++) {
    s.adj[i] = neighbors(s, i).reduce((n, j) => n + s.mine[j], 0);
  }
}

export function flagsPlaced(s: State): number {
  return s.view.reduce((n, v) => n + (v === FLAG ? 1 : 0), 0);
}

function isOver(s: State) {
  return s.status === 'won' || s.status === 'lost';
}

/** Opens a cell (flood-filling blank areas). Returns true if anything changed. */
export function reveal(s: State, i: number, rng: Rng = Math.random): boolean {
  if (isOver(s) || s.view[i] !== HIDDEN) return false;
  if (s.status === 'ready') {
    placeMines(s, i, rng);
    s.status = 'playing';
  }
  if (s.mine[i]) {
    s.view[i] = OPEN;
    s.exploded = i;
    s.status = 'lost';
    return true;
  }
  const stack = [i];
  while (stack.length) {
    const j = stack.pop()!;
    if (s.view[j] !== HIDDEN) continue;
    s.view[j] = OPEN;
    if (s.adj[j] === 0) {
      for (const k of neighbors(s, j)) if (s.view[k] === HIDDEN) stack.push(k);
    }
  }
  checkWin(s);
  return true;
}

export function toggleFlag(s: State, i: number): boolean {
  if (isOver(s) || s.view[i] === OPEN) return false;
  s.view[i] = s.view[i] === FLAG ? HIDDEN : FLAG;
  return true;
}

/** Tapping an open number whose flags are all placed opens the rest of its neighbours. */
export function chord(s: State, i: number, rng: Rng = Math.random): boolean {
  if (isOver(s) || s.view[i] !== OPEN || s.adj[i] === 0) return false;
  const around = neighbors(s, i);
  const flags = around.filter((j) => s.view[j] === FLAG).length;
  if (flags !== s.adj[i]) return false;
  let changed = false;
  for (const j of around) {
    if (s.view[j] === HIDDEN) changed = reveal(s, j, rng) || changed;
    if (s.status === 'lost') break;
  }
  return changed;
}

function checkWin(s: State) {
  const open = s.view.reduce((n, v) => n + (v === OPEN ? 1 : 0), 0);
  if (open === s.view.length - s.mines) {
    s.status = 'won';
    for (let i = 0; i < s.view.length; i++) if (s.mine[i]) s.view[i] = FLAG;
  }
}
