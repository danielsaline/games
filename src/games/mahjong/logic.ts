// Mahjong solitaire rules and solvable deals. No DOM.
//
// Faces: 0–8 dots, 9–17 bamboo, 18–26 characters, 27–30 winds, 31–33 dragons
// (four of each), 34–37 flowers and 38–41 seasons (one of each; any flower
// matches any flower, any season any season).

import type { Pos } from './layouts';

export type Rng = () => number;
export const FACE_COUNT = 42;
export const EMPTY = -1;

export const matchKey = (f: number) => (f < 34 ? f : f < 38 ? 34 : 38);
export const matches = (a: number, b: number) => a !== EMPTY && b !== EMPTY && matchKey(a) === matchKey(b);

// ----- geometry -----

export interface Geometry {
  positions: Pos[];
  /** Indices of tiles directly above (overlapping, one layer up). */
  above: number[][];
  /** Indices of tiles directly below (overlapping, one layer down). */
  below: number[][];
  left: number[][];
  right: number[][];
}

export function geometry(positions: Pos[]): Geometry {
  const n = positions.length;
  const above: number[][] = Array.from({ length: n }, () => []);
  const below: number[][] = Array.from({ length: n }, () => []);
  const left: number[][] = Array.from({ length: n }, () => []);
  const right: number[][] = Array.from({ length: n }, () => []);
  for (let i = 0; i < n; i++) {
    const a = positions[i];
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const b = positions[j];
      const overlapX = Math.abs(a.x - b.x) < 2;
      const overlapY = Math.abs(a.y - b.y) < 2;
      if (b.z === a.z + 1 && overlapX && overlapY) above[i].push(j);
      if (b.z === a.z - 1 && overlapX && overlapY) below[i].push(j);
      if (b.z === a.z && overlapY && b.x === a.x - 2) left[i].push(j);
      if (b.z === a.z && overlapY && b.x === a.x + 2) right[i].push(j);
    }
  }
  return { positions, above, below, left, right };
}

/** A tile can be taken if nothing is on top and one long side is open. */
export function isFree(g: Geometry, present: (i: number) => boolean, i: number): boolean {
  if (g.above[i].some(present)) return false;
  return !g.left[i].some(present) || !g.right[i].some(present);
}

export function freeTiles(g: Geometry, faces: number[]): number[] {
  const present = (i: number) => faces[i] !== EMPTY;
  return faces.map((_, i) => i).filter((i) => present(i) && isFree(g, present, i));
}

/** A matching pair of free tiles, or null when stuck. */
export function findPair(g: Geometry, faces: number[]): [number, number] | null {
  const free = freeTiles(g, faces);
  const seen = new Map<number, number>();
  for (const i of free) {
    const k = matchKey(faces[i]);
    const j = seen.get(k);
    if (j !== undefined) return [j, i];
    seen.set(k, i);
  }
  return null;
}

// ----- dealing -----

/** All 144 faces grouped into 72 matching pairs. */
function allPairs(): [number, number][] {
  const pairs: [number, number][] = [];
  for (let f = 0; f < 34; f++) pairs.push([f, f], [f, f]);
  pairs.push([34, 35], [36, 37], [38, 39], [40, 41]);
  return pairs;
}

function shuffle<T>(a: T[], rng: Rng): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Picks the order to fill `slots` two at a time so that removing pairs in the
 * reverse order always works: each new pair must be free given everything
 * placed so far, and tiles go in only after whatever they rest on.
 * Returns the pairs of slot indices in placement order, or null on a dead end.
 */
function placementOrder(g: Geometry, slots: number[], rng: Rng): [number, number][] | null {
  const inSet = new Set(slots);
  const placed = new Set<number>();
  const present = (i: number) => placed.has(i);
  const order: [number, number][] = [];

  // Horizontal "row" each slot belongs to (connected through left/right neighbours).
  const rowId = new Map<number, number>();
  let rows = 0;
  for (const s of slots) {
    if (rowId.has(s)) continue;
    const stack = [s];
    rowId.set(s, rows);
    while (stack.length) {
      const i = stack.pop()!;
      for (const j of [...g.left[i], ...g.right[i]]) {
        if (inSet.has(j) && !rowId.has(j)) { rowId.set(j, rows); stack.push(j); }
      }
    }
    rows++;
  }
  const rowStarted = new Set<number>();

  // Rows must grow outward from one starting tile: a second, separate block in
  // the same row would leave a gap that could never be filled.
  const keepsRowTogether = (i: number) =>
    !rowStarted.has(rowId.get(i)!) || [...g.left[i], ...g.right[i]].some(present);

  while (placed.size < slots.length) {
    const ready = slots.filter((i) => !placed.has(i) && g.below[i].every((j) => !inSet.has(j) || placed.has(j)));
    shuffle(ready, rng);
    let found: [number, number] | null = null;
    outer: for (let a = 0; a < ready.length; a++) {
      const p = ready[a];
      if (!keepsRowTogether(p)) continue;
      placed.add(p);
      const pRow = rowId.get(p)!;
      const hadRow = rowStarted.has(pRow);
      rowStarted.add(pRow);
      for (let b = 0; b < ready.length; b++) {
        const q = ready[b];
        if (q === p || !keepsRowTogether(q)) continue;
        placed.add(q);
        const ok = isFree(g, present, p) && isFree(g, present, q);
        placed.delete(q);
        if (ok) { found = [p, q]; break; }
      }
      placed.delete(p);
      if (!hadRow) rowStarted.delete(pRow);
      if (found) break outer;
    }
    if (!found) return null;
    placed.add(found[0]);
    placed.add(found[1]);
    rowStarted.add(rowId.get(found[0])!);
    rowStarted.add(rowId.get(found[1])!);
    order.push(found);
  }
  return order;
}

/** Deals faces onto `slots` so the board can always be cleared. */
function dealOnto(g: Geometry, slots: number[], pairs: [number, number][], rng: Rng, faces: number[]) {
  for (let attempt = 0; attempt < 500; attempt++) {
    const order = placementOrder(g, slots, rng);
    if (!order) continue;
    shuffle(pairs, rng);
    order.forEach(([p, q], k) => { faces[p] = pairs[k][0]; faces[q] = pairs[k][1]; });
    return order;
  }
  throw new Error('could not deal a solvable layout');
}

export function deal(g: Geometry, rng: Rng = Math.random): { faces: number[]; order: [number, number][] } {
  const n = g.positions.length;
  const pairs = shuffle(allPairs(), rng).slice(0, n / 2);
  const faces = Array(n).fill(EMPTY);
  const order = dealOnto(g, faces.map((_, i) => i), pairs, rng, faces);
  return { faces, order };
}

/** Re-deals the remaining tiles onto their current spots, keeping the board solvable. */
export function reshuffle(g: Geometry, faces: number[], rng: Rng = Math.random): number[] {
  const slots = faces.map((f, i) => (f === EMPTY ? -1 : i)).filter((i) => i >= 0);
  // Re-pair the remaining faces: each match group has an even count.
  const groups = new Map<number, number[]>();
  for (const i of slots) {
    const k = matchKey(faces[i]);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(faces[i]);
  }
  const pairs: [number, number][] = [];
  for (const list of groups.values()) for (let k = 0; k + 1 < list.length; k += 2) pairs.push([list[k], list[k + 1]]);
  const next = faces.slice();
  dealOnto(g, slots, pairs, rng, next);
  return next;
}
