import { describe, expect, it } from 'vitest';
import { LAYOUTS } from './layouts';
import { deal, EMPTY, findPair, geometry, isFree, matches, reshuffle } from './logic';

function seeded(seed: number) {
  let x = seed;
  return () => ((x = (x * 16807) % 2147483647) / 2147483647);
}

describe('layouts', () => {
  it.each(LAYOUTS.map((l) => [l.id, l] as const))('%s has an even tile count and no overlaps', (_, l) => {
    expect(l.positions.length % 2).toBe(0);
    const keys = new Set(l.positions.map((p) => `${p.x},${p.y},${p.z}`));
    expect(keys.size).toBe(l.positions.length);
  });

  it('turtle has the classic 144 tiles', () => {
    expect(LAYOUTS.find((l) => l.id === 'turtle')!.positions).toHaveLength(144);
  });
});

describe('free tiles', () => {
  it('needs an open left or right side and nothing on top', () => {
    const g = geometry([
      { x: 0, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }, { x: 4, y: 0, z: 0 },
      { x: 2, y: 0, z: 1 },
    ]);
    const all = () => true;
    expect(isFree(g, all, 0)).toBe(true); // open left
    expect(isFree(g, all, 1)).toBe(false); // both sides blocked and covered
    expect(isFree(g, all, 3)).toBe(true);
    expect(isFree(g, (i) => i !== 3 && i !== 0, 1)).toBe(true);
  });
});

describe('deals', () => {
  it.each(LAYOUTS.map((l) => [l.id, l] as const))('%s can be cleared by removing pairs in reverse order', (_, l) => {
    const g = geometry(l.positions);
    for (let seed = 1; seed <= 5; seed++) {
      const { faces, order } = deal(g, seeded(seed));
      expect(faces.every((f) => f !== EMPTY)).toBe(true);
      const board = faces.slice();
      for (const [p, q] of [...order].reverse()) {
        const present = (i: number) => board[i] !== EMPTY;
        expect(isFree(g, present, p)).toBe(true);
        expect(isFree(g, present, q)).toBe(true);
        expect(matches(board[p], board[q])).toBe(true);
        board[p] = EMPTY;
        board[q] = EMPTY;
      }
    }
  });

  it('reshuffles a part-played board into a clearable one', () => {
    const l = LAYOUTS.find((x) => x.id === 'turtle')!;
    const g = geometry(l.positions);
    let faces = deal(g, seeded(9)).faces;
    // Play 20 pairs, then reshuffle and finish greedily.
    for (let k = 0; k < 20; k++) {
      const [a, b] = findPair(g, faces)!;
      faces[a] = EMPTY;
      faces[b] = EMPTY;
    }
    const before = faces.filter((f) => f !== EMPTY).sort();
    faces = reshuffle(g, faces, seeded(4));
    expect(faces.filter((f) => f !== EMPTY).sort()).toEqual(before);
    expect(findPair(g, faces)).not.toBeNull();
  });
});
