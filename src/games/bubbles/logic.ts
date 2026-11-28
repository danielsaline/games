// Bubble shooter field and physics in "bubble units" (one bubble = 1 wide). No DOM.
//
// The field is hex-packed: rows alternate between 8 bubbles ("wide") and 7
// bubbles shifted half a bubble right ("narrow"). Row 0 hangs from the ceiling.

export const COLS = 8;
export const RH = Math.sqrt(3) / 2; // row height
export const MAX_ROWS = 14;
/** Bubbles may sit in rows 0–11 (counting rows the ceiling has dropped); row 12 loses. */
export const DEAD_ROW = 12;
export const DEAD_Y = (DEAD_ROW - 1) * RH + 1.05;
export const LAUNCH_X = COLS / 2;
export const LAUNCH_Y = DEAD_Y + 1.15;
export const TOTAL_H = LAUNCH_Y + 0.85;
export const MIN_ANGLE = Math.PI * 0.08;
export const MAX_ANGLE = Math.PI * 0.92;
export const EMPTY = -1;

export type Rng = () => number;
export type Cell = [number, number];

export interface Field {
  rows: number[][];
  /** Flips each time a row is pushed in at the top, so the packing stays consistent. */
  parity: 0 | 1;
  /** Rows the ceiling has moved down (puzzle mode pressure). */
  ceiling: number;
}

export const isNarrow = (f: Field, r: number) => ((r + f.parity) & 1) === 1;
export const widthOf = (f: Field, r: number) => (isNarrow(f, r) ? COLS - 1 : COLS);
export const ceilingY = (f: Field) => f.ceiling * RH;

export function emptyField(): Field {
  const f: Field = { rows: [], parity: 0, ceiling: 0 };
  for (let r = 0; r < MAX_ROWS; r++) f.rows.push(Array(widthOf(f, r)).fill(EMPTY));
  return f;
}

export function center(f: Field, r: number, c: number): { x: number; y: number } {
  return { x: c + (isNarrow(f, r) ? 1 : 0.5), y: ceilingY(f) + r * RH + 0.5 };
}

export function neighbors(f: Field, r: number, c: number): Cell[] {
  const out: Cell[] = [[r, c - 1], [r, c + 1]];
  const adj = isNarrow(f, r) ? [c, c + 1] : [c - 1, c];
  for (const rr of [r - 1, r + 1]) for (const cc of adj) out.push([rr, cc]);
  return out.filter(([rr, cc]) => rr >= 0 && rr < MAX_ROWS && cc >= 0 && cc < widthOf(f, rr));
}

export const get = (f: Field, r: number, c: number) => f.rows[r]?.[c] ?? EMPTY;

export function cells(f: Field): Cell[] {
  const out: Cell[] = [];
  f.rows.forEach((row, r) => row.forEach((v, c) => { if (v !== EMPTY) out.push([r, c]); }));
  return out;
}

export function colorsPresent(f: Field): number[] {
  return [...new Set(cells(f).map(([r, c]) => f.rows[r][c]))].sort();
}

export const isClear = (f: Field) => cells(f).length === 0;

/** True once any bubble reaches the dead row. */
export function isLost(f: Field): boolean {
  return cells(f).some(([r]) => r + f.ceiling >= DEAD_ROW);
}

/** Fills the top `n` rows; neighbouring bubbles often share a colour so groups form. */
export function fillRows(f: Field, n: number, colors: number, rng: Rng) {
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < widthOf(f, r); c++) {
      const prev = c > 0 ? f.rows[r][c - 1] : EMPTY;
      const up = r > 0 ? f.rows[r - 1][Math.min(c, widthOf(f, r - 1) - 1)] : EMPTY;
      const roll = rng();
      f.rows[r][c] = roll < 0.3 && prev !== EMPTY ? prev : roll < 0.45 && up !== EMPTY ? up : Math.floor(rng() * colors);
    }
  }
}

/** Pushes a fresh row in at the top (endless mode pressure). */
export function pushRow(f: Field, colors: number, rng: Rng) {
  f.parity = (f.parity ^ 1) as 0 | 1;
  const row = Array(widthOf(f, 0)).fill(0).map(() => Math.floor(rng() * colors));
  f.rows.unshift(row);
  f.rows.length = MAX_ROWS;
  // Re-fit lower rows to their (now flipped) widths.
  for (let r = 1; r < MAX_ROWS; r++) {
    const w = widthOf(f, r);
    const old = f.rows[r] ?? [];
    f.rows[r] = Array.from({ length: w }, (_, c) => old[c] ?? EMPTY);
  }
}

// ----- shooting -----

export interface Trace {
  /** Start, any wall bounces, and the point of contact. */
  points: { x: number; y: number }[];
  cell: Cell | null;
}

export const clampAngle = (a: number) => Math.max(MIN_ANGLE, Math.min(MAX_ANGLE, a));

/** Follows a shot from the launcher at `angle` (radians, 0 = right, π/2 = straight up). */
export function trace(f: Field, angle: number): Trace {
  const a = clampAngle(angle);
  let dx = Math.cos(a);
  const dy = -Math.sin(a);
  let x = LAUNCH_X;
  let y = LAUNCH_Y;
  const points = [{ x, y }];
  const step = 0.08;
  const top = ceilingY(f) + 0.5;
  for (let i = 0; i < 4000; i++) {
    x += dx * step;
    y += dy * step;
    if (x < 0.5) { x = 1 - x; dx = -dx; points.push({ x: 0.5, y }); }
    if (x > COLS - 0.5) { x = 2 * (COLS - 0.5) - x; dx = -dx; points.push({ x: COLS - 0.5, y }); }
    if (y <= top) { y = top; break; }
    const approx = Math.round((y - ceilingY(f) - 0.5) / RH);
    let hit = false;
    for (let r = Math.max(0, approx - 1); r <= Math.min(MAX_ROWS - 1, approx + 1) && !hit; r++) {
      for (let c = 0; c < widthOf(f, r); c++) {
        if (f.rows[r][c] === EMPTY) continue;
        const p = center(f, r, c);
        if ((p.x - x) ** 2 + (p.y - y) ** 2 < 0.85 * 0.85) { hit = true; break; }
      }
    }
    if (hit) break;
  }
  points.push({ x, y });
  return { points, cell: landing(f, x, y) };
}

/** Nearest empty cell to (x, y) that the bubble can stick to. */
function landing(f: Field, x: number, y: number): Cell | null {
  let best: Cell | null = null;
  let bestD = Infinity;
  for (let r = 0; r < MAX_ROWS; r++) {
    for (let c = 0; c < widthOf(f, r); c++) {
      if (f.rows[r][c] !== EMPTY) continue;
      const attachable = r === 0 || neighbors(f, r, c).some(([rr, cc]) => f.rows[rr][cc] !== EMPTY);
      if (!attachable) continue;
      const p = center(f, r, c);
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bestD) { bestD = d; best = [r, c]; }
    }
  }
  return best;
}

export interface Result {
  popped: { cell: Cell; color: number }[];
  dropped: { cell: Cell; color: number }[];
}

/** Sticks a bubble in place, pops a group of 3+, and drops anything left hanging. */
export function place(f: Field, [r, c]: Cell, color: number): Result {
  f.rows[r][c] = color;
  const group: Cell[] = [[r, c]];
  const seen = new Set([`${r},${c}`]);
  for (let i = 0; i < group.length; i++) {
    for (const [rr, cc] of neighbors(f, group[i][0], group[i][1])) {
      const k = `${rr},${cc}`;
      if (!seen.has(k) && f.rows[rr][cc] === color) { seen.add(k); group.push([rr, cc]); }
    }
  }
  const result: Result = { popped: [], dropped: [] };
  if (group.length < 3) return result;
  for (const [gr, gc] of group) {
    result.popped.push({ cell: [gr, gc], color });
    f.rows[gr][gc] = EMPTY;
  }
  // Everything still connected to the ceiling stays; the rest falls.
  const attached = new Set<string>();
  const stack: Cell[] = [];
  f.rows[0].forEach((v, cc) => { if (v !== EMPTY) { attached.add(`0,${cc}`); stack.push([0, cc]); } });
  while (stack.length) {
    const [ar, ac] = stack.pop()!;
    for (const [rr, cc] of neighbors(f, ar, ac)) {
      const k = `${rr},${cc}`;
      if (!attached.has(k) && f.rows[rr][cc] !== EMPTY) { attached.add(k); stack.push([rr, cc]); }
    }
  }
  for (const [cr, cc] of cells(f)) {
    if (!attached.has(`${cr},${cc}`)) {
      result.dropped.push({ cell: [cr, cc], color: f.rows[cr][cc] });
      f.rows[cr][cc] = EMPTY;
    }
  }
  return result;
}

export const scoreFor = (res: Result) => res.popped.length * 10 + res.dropped.length * 25;

/** A colour for the launcher, chosen from those still on the board. */
export function dealColor(f: Field, maxColors: number, rng: Rng): number {
  const present = colorsPresent(f);
  const pool = present.length ? present : Array.from({ length: maxColors }, (_, i) => i);
  return pool[Math.floor(rng() * pool.length)];
}

/** Deterministic starting field for puzzle n (0-based): bigger and more colourful as n grows. */
export function puzzleField(n: number): { field: Field; colors: number } {
  let seed = n * 7919 + 13;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const rows = Math.min(9, 4 + Math.floor(n / 4));
  const colors = Math.min(6, 3 + Math.floor(n / 6));
  const f = emptyField();
  fillRows(f, rows, colors, rng);
  return { field: f, colors };
}

export const PUZZLE_COUNT = 30;
