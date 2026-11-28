// Pure 2048 rules: no DOM. Tiles keep stable ids so the view can animate them.

export const SIZE = 4;
export const WIN_VALUE = 2048;

export interface Tile {
  id: number;
  v: number;
  r: number;
  c: number;
  /** Ids of the two tiles that merged into this one on the last move. */
  from?: [number, number];
  /** Spawned on the last move. */
  isNew?: boolean;
}

export interface State {
  tiles: Tile[];
  score: number;
  nextId: number;
  /** Reached WIN_VALUE at some point. */
  won: boolean;
  /** Player chose to continue after winning. */
  keepPlaying: boolean;
  over: boolean;
}

export type Dir = 'up' | 'down' | 'left' | 'right';
export type Rng = () => number;

export function newGame(rng: Rng = Math.random): State {
  let s: State = { tiles: [], score: 0, nextId: 1, won: false, keepPlaying: false, over: false };
  s = spawn(s, rng);
  s = spawn(s, rng);
  return s;
}

function emptyCells(tiles: Tile[]): [number, number][] {
  const taken = new Set(tiles.map((t) => t.r * SIZE + t.c));
  const out: [number, number][] = [];
  for (let i = 0; i < SIZE * SIZE; i++) if (!taken.has(i)) out.push([Math.floor(i / SIZE), i % SIZE]);
  return out;
}

export function spawn(s: State, rng: Rng): State {
  const cells = emptyCells(s.tiles);
  if (!cells.length) return s;
  const [r, c] = cells[Math.floor(rng() * cells.length)];
  const v = rng() < 0.9 ? 2 : 4;
  return { ...s, tiles: [...s.tiles, { id: s.nextId, v, r, c, isNew: true }], nextId: s.nextId + 1 };
}

/** Returns the new state, or null if the move changes nothing. */
export function move(s: State, dir: Dir, rng: Rng = Math.random): State | null {
  const grid: (Tile | undefined)[][] = Array.from({ length: SIZE }, () => Array(SIZE).fill(undefined));
  for (const t of s.tiles) grid[t.r][t.c] = { id: t.id, v: t.v, r: t.r, c: t.c };

  // Cell at index i along line `line`, where i = 0 is the edge tiles slide toward.
  const at = (line: number, i: number): [number, number] => {
    switch (dir) {
      case 'left': return [line, i];
      case 'right': return [line, SIZE - 1 - i];
      case 'up': return [i, line];
      case 'down': return [SIZE - 1 - i, line];
    }
  };

  let nextId = s.nextId;
  let score = s.score;
  let changed = false;
  const tiles: Tile[] = [];

  for (let line = 0; line < SIZE; line++) {
    const row: Tile[] = [];
    for (let i = 0; i < SIZE; i++) {
      const [r, c] = at(line, i);
      const t = grid[r][c];
      if (t) row.push(t);
    }
    let pos = 0;
    for (let i = 0; i < row.length; i++) {
      const [r, c] = at(line, pos);
      const a = row[i];
      const b = row[i + 1];
      if (b && a.v === b.v) {
        const v = a.v * 2;
        tiles.push({ id: nextId++, v, r, c, from: [a.id, b.id] });
        score += v;
        changed = true;
        i++;
      } else {
        if (a.r !== r || a.c !== c) changed = true;
        tiles.push({ ...a, r, c });
      }
      pos++;
    }
  }

  if (!changed) return null;

  let next: State = { ...s, tiles, score, nextId };
  if (!next.won && tiles.some((t) => t.v >= WIN_VALUE)) next.won = true;
  next = spawn(next, rng);
  next.over = !canMove(next.tiles);
  return next;
}

export function canMove(tiles: Tile[]): boolean {
  if (tiles.length < SIZE * SIZE) return true;
  const grid: number[][] = Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
  for (const t of tiles) grid[t.r][t.c] = t.v;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (c + 1 < SIZE && grid[r][c] === grid[r][c + 1]) return true;
      if (r + 1 < SIZE && grid[r][c] === grid[r + 1][c]) return true;
    }
  }
  return false;
}
