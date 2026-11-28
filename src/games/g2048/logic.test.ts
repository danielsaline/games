import { describe, expect, it } from 'vitest';
import { canMove, move, type State, type Tile } from './logic';

const noSpawnRng = () => 0.999; // spawns in the last empty cell (bottom-right), away from row 0

function board(rows: number[][]): State {
  const tiles: Tile[] = [];
  let id = 1;
  rows.forEach((row, r) => row.forEach((v, c) => { if (v) tiles.push({ id: id++, v, r, c }); }));
  return { tiles, score: 0, nextId: id, won: false, keepPlaying: false, over: false };
}

function grid(s: State): number[][] {
  const g = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  for (const t of s.tiles) g[t.r][t.c] = t.v;
  return g;
}

describe('2048 move', () => {
  it('merges each pair only once, toward the edge', () => {
    const s = move(board([[2, 2, 2, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left', noSpawnRng)!;
    expect(grid(s)[0]).toEqual([4, 4, 0, 0]);
    expect(s.score).toBe(8);
  });

  it('does not merge a freshly merged tile again', () => {
    const s = move(board([[4, 2, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left', noSpawnRng)!;
    expect(grid(s)[0]).toEqual([4, 4, 0, 0]);
  });

  it('slides right with the correct priority', () => {
    const s = move(board([[2, 2, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'right', noSpawnRng)!;
    expect(grid(s)[0]).toEqual([0, 0, 2, 4]);
  });

  it('moves columns up and down', () => {
    const s = move(board([[2, 0, 0, 0], [2, 0, 0, 0], [4, 0, 0, 0], [0, 0, 0, 0]]), 'down', noSpawnRng)!;
    expect(grid(s).map((r) => r[0])).toEqual([0, 0, 4, 4]);
  });

  it('returns null when nothing moves', () => {
    expect(move(board([[2, 4, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left')).toBeNull();
  });

  it('records merge sources and spawns exactly one tile', () => {
    const before = board([[2, 2, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]);
    const s = move(before, 'left', noSpawnRng)!;
    expect(s.tiles.find((t) => t.v === 4)!.from).toEqual([1, 2]);
    expect(s.tiles.filter((t) => t.isNew)).toHaveLength(1);
  });

  it('flags a win at 2048', () => {
    const s = move(board([[1024, 1024, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]), 'left', noSpawnRng)!;
    expect(s.won).toBe(true);
  });
});

describe('canMove', () => {
  it('detects a locked board', () => {
    const s = board([[2, 4, 2, 4], [4, 2, 4, 2], [2, 4, 2, 4], [4, 2, 4, 2]]);
    expect(canMove(s.tiles)).toBe(false);
  });
  it('finds a merge on a full board', () => {
    const s = board([[2, 2, 8, 4], [4, 8, 4, 2], [2, 4, 2, 4], [4, 2, 4, 2]]);
    expect(canMove(s.tiles)).toBe(true);
  });
});
