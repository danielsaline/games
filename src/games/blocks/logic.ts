// Sliding block puzzle rules and solver. No DOM, no imports, so the
// generator script can run this file directly with Node.
//
// Board: 6×6, exit on the right edge of row 2. Block 0 is the target
// (horizontal, on the exit row). A "move" slides one block any distance.
//
// Puzzle strings are 36 chars, row-major: '.' empty, 'A' target, 'B'… others.

export const N = 6;
export const EXIT_ROW = 2;

export interface Block {
  /** Row and column of the top-left cell in the starting layout. */
  r: number;
  c: number;
  len: number;
  /** Horizontal blocks move left/right; vertical ones up/down. */
  h: boolean;
}

/** One coordinate per block: column for horizontal blocks, row for vertical. */
export type Pos = number[];

export interface Move {
  block: number;
  to: number;
}

export function parse(s: string): { blocks: Block[]; pos: Pos } {
  if (s.length !== N * N) throw new Error('puzzle must be 36 chars');
  const cells = new Map<string, number[]>();
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '.') continue;
    if (!cells.has(ch)) cells.set(ch, []);
    cells.get(ch)!.push(i);
  }
  const letters = [...cells.keys()].sort();
  if (letters[0] !== 'A') throw new Error('puzzle needs a target block A');
  const blocks = letters.map((ch) => {
    const idx = cells.get(ch)!;
    const r = Math.floor(idx[0] / N);
    const c = idx[0] % N;
    const h = idx.length > 1 && idx[1] === idx[0] + 1;
    return { r, c, len: idx.length, h };
  });
  return { blocks, pos: blocks.map((b) => (b.h ? b.c : b.r)) };
}

export function encode(blocks: Block[], pos: Pos): string {
  const out = Array(N * N).fill('.');
  blocks.forEach((b, i) => {
    for (let k = 0; k < b.len; k++) {
      const r = b.h ? b.r : pos[i] + k;
      const c = b.h ? pos[i] + k : b.c;
      out[r * N + c] = String.fromCharCode(65 + i);
    }
  });
  return out.join('');
}

/** Grid of block index + 1 per cell (0 = empty). */
export function occupancy(blocks: Block[], pos: Pos): Uint8Array {
  const g = new Uint8Array(N * N);
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    for (let k = 0; k < b.len; k++) {
      const r = b.h ? b.r : pos[i] + k;
      const c = b.h ? pos[i] + k : b.c;
      g[r * N + c] = i + 1;
    }
  }
  return g;
}

/** How far block i can slide: [lowest, highest] start coordinate. */
export function range(blocks: Block[], pos: Pos, i: number, grid = occupancy(blocks, pos)): [number, number] {
  const b = blocks[i];
  const at = (k: number) => (b.h ? grid[b.r * N + k] : grid[k * N + b.c]);
  let lo = pos[i];
  while (lo > 0 && at(lo - 1) === 0) lo--;
  let hi = pos[i];
  while (hi + b.len < N && at(hi + b.len) === 0) hi++;
  return [lo, hi];
}

export function moves(blocks: Block[], pos: Pos): Move[] {
  const grid = occupancy(blocks, pos);
  const out: Move[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const [lo, hi] = range(blocks, pos, i, grid);
    for (let to = lo; to <= hi; to++) if (to !== pos[i]) out.push({ block: i, to });
  }
  return out;
}

export function isSolved(blocks: Block[], pos: Pos): boolean {
  return pos[0] === N - blocks[0].len;
}

export const key = (pos: Pos) => String.fromCharCode(...pos.map((p) => 48 + p));

/** Shortest solution as a list of moves, or null if unsolvable. */
export function solve(blocks: Block[], start: Pos, maxStates = 500_000): Move[] | null {
  if (isSolved(blocks, start)) return [];
  const parent = new Map<string, { prev: string; move: Move } | null>([[key(start), null]]);
  let frontier: Pos[] = [start];
  while (frontier.length) {
    const next: Pos[] = [];
    for (const pos of frontier) {
      const k = key(pos);
      for (const m of moves(blocks, pos)) {
        const p = pos.slice();
        p[m.block] = m.to;
        const pk = key(p);
        if (parent.has(pk)) continue;
        parent.set(pk, { prev: k, move: m });
        if (isSolved(blocks, p)) {
          const path: Move[] = [];
          let cur: string | undefined = pk;
          while (cur) {
            const e = parent.get(cur);
            if (!e) break;
            path.push(e.move);
            cur = e.prev;
          }
          return path.reverse();
        }
        next.push(p);
      }
      if (parent.size > maxStates) return null;
    }
    frontier = next;
  }
  return null;
}
