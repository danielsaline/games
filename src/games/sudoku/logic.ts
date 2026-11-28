// Sudoku solving, grading and generation. No DOM.
// Grids are arrays of 81 numbers, 0 = empty. Candidates are bitmasks (bit d = digit d).

export type Grid = number[];
export type Level = 1 | 2 | 3 | 4;
export type Rng = () => number;

export const ALL = 0b1111111110;

// ----- geometry -----
export const rowOf = (i: number) => Math.floor(i / 9);
export const colOf = (i: number) => i % 9;
export const boxOf = (i: number) => Math.floor(rowOf(i) / 3) * 3 + Math.floor(colOf(i) / 3);

/** 27 units: 9 rows, 9 columns, 9 boxes. */
export const UNITS: number[][] = [
  ...Array.from({ length: 9 }, (_, r) => Array.from({ length: 9 }, (_, c) => r * 9 + c)),
  ...Array.from({ length: 9 }, (_, c) => Array.from({ length: 9 }, (_, r) => r * 9 + c)),
  ...Array.from({ length: 9 }, (_, b) =>
    Array.from({ length: 9 }, (_, k) => (Math.floor(b / 3) * 3 + Math.floor(k / 3)) * 9 + (b % 3) * 3 + (k % 3))),
];

export const PEERS: number[][] = Array.from({ length: 81 }, (_, i) => {
  const set = new Set<number>();
  for (const u of UNITS) if (u.includes(i)) u.forEach((j) => j !== i && set.add(j));
  return [...set];
});

const popcount = (m: number) => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
const digitsOf = (m: number) => { const out: number[] = []; for (let d = 1; d <= 9; d++) if (m & (1 << d)) out.push(d); return out; };

function candidates(g: Grid): number[] {
  const cand = Array(81).fill(0);
  for (let i = 0; i < 81; i++) {
    if (g[i]) continue;
    let m = ALL;
    for (const j of PEERS[i]) if (g[j]) m &= ~(1 << g[j]);
    cand[i] = m;
  }
  return cand;
}

// ----- brute-force solver (counts solutions up to a limit) -----

export function countSolutions(g: Grid, limit = 2, out?: Grid): number {
  const grid = g.slice();
  let count = 0;
  const rec = (): boolean => {
    // Most constrained empty cell first.
    let best = -1;
    let bestMask = 0;
    let bestN = 10;
    for (let i = 0; i < 81; i++) {
      if (grid[i]) continue;
      let m = ALL;
      for (const j of PEERS[i]) if (grid[j]) m &= ~(1 << grid[j]);
      const n = popcount(m);
      if (n === 0) return false;
      if (n < bestN) { best = i; bestMask = m; bestN = n; if (n === 1) break; }
    }
    if (best < 0) {
      count++;
      if (out && count === 1) out.splice(0, 81, ...grid);
      return count >= limit;
    }
    for (const d of digitsOf(bestMask)) {
      grid[best] = d;
      if (rec()) return true;
    }
    grid[best] = 0;
    return false;
  };
  rec();
  return count;
}

export function randomSolution(rng: Rng): Grid {
  const grid: Grid = Array(81).fill(0);
  const rec = (i: number): boolean => {
    if (i === 81) return true;
    let m = ALL;
    for (const j of PEERS[i]) if (grid[j]) m &= ~(1 << grid[j]);
    const ds = digitsOf(m);
    for (let k = ds.length - 1; k > 0; k--) {
      const j = Math.floor(rng() * (k + 1));
      [ds[k], ds[j]] = [ds[j], ds[k]];
    }
    for (const d of ds) {
      grid[i] = d;
      if (rec(i + 1)) return true;
    }
    grid[i] = 0;
    return false;
  };
  rec(0);
  return grid;
}

// ----- human-style logical solver used for grading -----

interface Board { g: Grid; cand: number[] }

function place(b: Board, i: number, d: number) {
  b.g[i] = d;
  b.cand[i] = 0;
  for (const j of PEERS[i]) b.cand[j] &= ~(1 << d);
}

/** Level 1 */
function nakedSingle(b: Board): boolean {
  for (let i = 0; i < 81; i++) {
    if (!b.g[i] && popcount(b.cand[i]) === 1) { place(b, i, digitsOf(b.cand[i])[0]); return true; }
  }
  return false;
}

/** Level 1 */
function hiddenSingle(b: Board): boolean {
  for (const u of UNITS) {
    for (let d = 1; d <= 9; d++) {
      let spot = -1;
      let n = 0;
      for (const i of u) if (b.cand[i] & (1 << d)) { spot = i; n++; }
      if (n === 1) { place(b, spot, d); return true; }
    }
  }
  return false;
}

/** Level 2: a digit confined to one line inside a box (or one box inside a line). */
function lockedCandidates(b: Board): boolean {
  let changed = false;
  for (let ui = 0; ui < 27; ui++) {
    const u = UNITS[ui];
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << d;
      const spots = u.filter((i) => b.cand[i] & bit);
      if (spots.length < 2) continue;
      // Every other unit that contains all the spots can lose d elsewhere.
      for (const v of UNITS) {
        if (v === u || !spots.every((i) => v.includes(i))) continue;
        for (const j of v) {
          if (!spots.includes(j) && b.cand[j] & bit) { b.cand[j] &= ~bit; changed = true; }
        }
      }
    }
    if (changed) return true;
  }
  return false;
}

/** Naked subsets: n cells in a unit sharing exactly n candidates. */
function nakedSubset(b: Board, n: number): boolean {
  for (const u of UNITS) {
    const open = u.filter((i) => !b.g[i] && popcount(b.cand[i]) <= n && popcount(b.cand[i]) >= 2);
    const combos = choose(open, n);
    for (const cells of combos) {
      const mask = cells.reduce((m, i) => m | b.cand[i], 0);
      if (popcount(mask) !== n) continue;
      let changed = false;
      for (const j of u) {
        if (!cells.includes(j) && b.cand[j] & mask) { b.cand[j] &= ~mask; changed = true; }
      }
      if (changed) return true;
    }
  }
  return false;
}

/** Hidden subsets: n digits in a unit that only fit in the same n cells. */
function hiddenSubset(b: Board, n: number): boolean {
  for (const u of UNITS) {
    const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((d) => {
      const c = u.filter((i) => b.cand[i] & (1 << d)).length;
      return c >= 2 && c <= n;
    });
    for (const ds of choose(digits, n)) {
      const mask = ds.reduce((m, d) => m | (1 << d), 0);
      const cells = u.filter((i) => b.cand[i] & mask);
      if (cells.length !== n) continue;
      let changed = false;
      for (const i of cells) {
        if (b.cand[i] & ~mask) { b.cand[i] &= mask; changed = true; }
      }
      if (changed) return true;
    }
  }
  return false;
}

/** X-wing on rows and on columns. */
function xWing(b: Board): boolean {
  for (const [lines, cross] of [[UNITS.slice(0, 9), UNITS.slice(9, 18)], [UNITS.slice(9, 18), UNITS.slice(0, 9)]]) {
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << d;
      const pos = lines.map((line) => line.map((i, k) => (b.cand[i] & bit ? k : -1)).filter((k) => k >= 0));
      for (let a = 0; a < 9; a++) {
        if (pos[a].length !== 2) continue;
        for (let c = a + 1; c < 9; c++) {
          if (pos[c].length !== 2 || pos[c][0] !== pos[a][0] || pos[c][1] !== pos[a][1]) continue;
          let changed = false;
          for (const k of pos[a]) {
            for (const j of cross[k]) {
              if (lines[a].includes(j) || lines[c].includes(j)) continue;
              if (b.cand[j] & bit) { b.cand[j] &= ~bit; changed = true; }
            }
          }
          if (changed) return true;
        }
      }
    }
  }
  return false;
}

function choose<T>(items: T[], n: number): T[][] {
  const out: T[][] = [];
  const rec = (start: number, acc: T[]) => {
    if (acc.length === n) { out.push(acc.slice()); return; }
    for (let i = start; i < items.length; i++) { acc.push(items[i]); rec(i + 1, acc); acc.pop(); }
  };
  rec(0, []);
  return out;
}

const TECHNIQUES: { level: Level; run: (b: Board) => boolean }[] = [
  { level: 1, run: nakedSingle },
  { level: 1, run: hiddenSingle },
  { level: 2, run: lockedCandidates },
  { level: 2, run: (b) => nakedSubset(b, 2) },
  { level: 3, run: (b) => hiddenSubset(b, 2) },
  { level: 3, run: (b) => nakedSubset(b, 3) },
  { level: 3, run: (b) => hiddenSubset(b, 3) },
  { level: 3, run: xWing },
];

/** True if the puzzle can be finished using only techniques up to `level`. */
export function solvesWith(g: Grid, level: Level): boolean {
  const b: Board = { g: g.slice(), cand: candidates(g) };
  for (;;) {
    if (b.g.every((v) => v)) return true;
    const t = TECHNIQUES.find((t) => t.level <= level && t.run(b));
    if (!t) return false;
  }
}

/** 1 easy … 3 hard by technique; 4 (expert) needs more than the level-3 toolkit. */
export function grade(g: Grid): Level {
  for (const level of [1, 2, 3] as Level[]) if (solvesWith(g, level)) return level;
  return 4;
}

// ----- generation -----

/** Fewest clues kept per level, so easy puzzles feel friendly. */
const MIN_CLUES: Record<Level, number> = { 1: 34, 2: 28, 3: 24, 4: 17 };

/**
 * Removes clues from a random solution while the puzzle stays unique and no
 * harder than `level`, then accepts it only if it grades exactly `level`.
 */
export function generate(level: Level, rng: Rng = Math.random, maxTries = 200): { puzzle: Grid; solution: Grid } {
  let fallback: { puzzle: Grid; solution: Grid } | null = null;
  for (let tries = 0; tries < maxTries; tries++) {
    const solution = randomSolution(rng);
    const puzzle = solution.slice();
    // Visit cells in symmetric pairs for a classic look.
    const order = Array.from({ length: 41 }, (_, i) => i);
    for (let k = order.length - 1; k > 0; k--) {
      const j = Math.floor(rng() * (k + 1));
      [order[k], order[j]] = [order[j], order[k]];
    }
    let clues = 81;
    for (const i of order) {
      const pair = i === 40 ? [40] : [i, 80 - i];
      if (clues - pair.length < MIN_CLUES[level]) continue;
      const saved = pair.map((p) => puzzle[p]);
      pair.forEach((p) => { puzzle[p] = 0; });
      const ok = countSolutions(puzzle, 2) === 1 && (level === 4 || solvesWith(puzzle, level));
      if (ok) clues -= pair.length;
      else pair.forEach((p, k) => { puzzle[p] = saved[k]; });
    }
    const g = grade(puzzle);
    if (g === level) return { puzzle, solution };
    if (!fallback || Math.abs(grade(fallback.puzzle) - level) > Math.abs(g - level)) fallback = { puzzle, solution };
  }
  return fallback!;
}
