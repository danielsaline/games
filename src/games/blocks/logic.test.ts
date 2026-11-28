import { describe, expect, it } from 'vitest';
import { encode, isSolved, moves, parse, range, solve } from './logic';

// Rows (6 chars each) joined into a 36-char puzzle.
const P = (...rows: string[]) => rows.join('');

describe('parse / encode', () => {
  it('round-trips and detects orientation', () => {
    const s = P(
      '..B...',
      '..B...',
      'AAB...',
      '...CCC',
      '......',
      '......',
    );
    const { blocks, pos } = parse(s);
    expect(blocks).toHaveLength(3);
    expect(blocks[0]).toMatchObject({ r: 2, c: 0, len: 2, h: true });
    expect(blocks[1]).toMatchObject({ r: 0, c: 2, len: 3, h: false });
    expect(blocks[2]).toMatchObject({ r: 3, c: 3, len: 3, h: true });
    expect(encode(blocks, pos)).toBe(s);
  });
});

describe('range and moves', () => {
  it('stops at other blocks and the walls', () => {
    const { blocks, pos } = parse(P(
      '......',
      '......',
      '.AA.B.',
      '....B.',
      '......',
      '......',
    ));
    expect(range(blocks, pos, 0)).toEqual([0, 2]);
    expect(range(blocks, pos, 1)).toEqual([0, 4]);
    expect(moves(blocks, pos)).toHaveLength(2 + 4);
  });
});

describe('solve', () => {
  it('finds the shortest solution', () => {
    // B must move down out of row 2 (1 move), then A slides out (1 move).
    const { blocks, pos } = parse(P(
      '......',
      '....B.',
      'AA..B.',
      '......',
      '......',
      '......',
    ));
    const path = solve(blocks, pos)!;
    expect(path).toHaveLength(2);
    const p = pos.slice();
    for (const m of path) p[m.block] = m.to;
    expect(isSolved(blocks, p)).toBe(true);
  });

  it('needs extra moves when a blocker is itself blocked', () => {
    // B can clear row 2 by going up, but C sits above it; going down is blocked
    // by D. Shortest: C left, B up, A out.
    const { blocks, pos } = parse(P(
      '...CC.',
      '....B.',
      'AA..B.',
      '......',
      '....D.',
      '....D.',
    ));
    expect(solve(blocks, pos)).toHaveLength(3);
  });

  it('returns null when unsolvable', () => {
    const { blocks, pos } = parse(P(
      '....B.',
      '....B.',
      'AA..B.',
      '....C.',
      '....C.',
      '....C.',
    ));
    expect(solve(blocks, pos)).toBeNull();
  });
});

describe('puzzle pack', async () => {
  const { default: pack } = await import('./puzzles.json');
  const all = (pack as [string, number][][]).flat();

  it('has 1,000 valid puzzles with the target on the exit row', () => {
    expect(all).toHaveLength(1000);
    expect(new Set(all.map((p) => p[0])).size).toBe(1000);
    for (const [s] of all) {
      const { blocks } = parse(s);
      expect(blocks[0]).toMatchObject({ r: 2, len: 2, h: true });
    }
  });

  it('stores the true minimum move count (spot check)', () => {
    for (let k = 0; k < all.length; k += 50) {
      const [s, par] = all[k];
      const { blocks, pos } = parse(s);
      expect(solve(blocks, pos)!.length).toBe(par);
    }
  });
});
