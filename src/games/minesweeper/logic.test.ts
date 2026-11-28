import { describe, expect, it } from 'vitest';
import { chord, create, FLAG, HIDDEN, neighbors, OPEN, reveal, toggleFlag, type State } from './logic';

/** Builds a playing board from a picture: '*' mine, '.' safe. */
function board(rows: string[]): State {
  const s = create('S');
  s.rows = rows.length;
  s.cols = rows[0].length;
  const n = s.rows * s.cols;
  s.mine = rows.join('').split('').map((ch) => (ch === '*' ? 1 : 0));
  s.mines = s.mine.filter(Boolean).length;
  s.view = Array(n).fill(HIDDEN);
  s.adj = Array.from({ length: n }, (_, i) => neighbors(s, i).reduce((a, j) => a + s.mine[j], 0));
  s.status = 'playing';
  return s;
}

describe('first reveal', () => {
  it('never hits a mine and opens an area', () => {
    for (let seed = 0; seed < 200; seed++) {
      let x = seed + 1;
      const rng = () => ((x = (x * 16807) % 2147483647) / 2147483647);
      const s = create('L');
      const start = 7 * 16 + 8;
      reveal(s, start, rng);
      expect(s.status).not.toBe('lost');
      expect(s.mine.reduce((a, b) => a + b, 0)).toBe(99);
      expect(s.adj[start]).toBe(0);
      expect(s.view.filter((v) => v === OPEN).length).toBeGreaterThan(1);
    }
  });
});

describe('reveal', () => {
  it('flood fills blanks and stops at numbers', () => {
    const s = board(['....', '....', '...*']);
    reveal(s, 0);
    // Everything except the mine opens, which wins and flags the mine.
    expect(s.status).toBe('won');
    expect(s.view[11]).toBe(FLAG);
  });

  it('loses on a mine and records it', () => {
    const s = board(['*...', '....', '...*']);
    reveal(s, 0);
    expect(s.status).toBe('lost');
    expect(s.exploded).toBe(0);
  });

  it('does not open flagged cells', () => {
    const s = board(['....', '....', '...*']);
    toggleFlag(s, 3);
    reveal(s, 0);
    expect(s.view[3]).toBe(FLAG);
    expect(s.status).toBe('playing');
  });
});

describe('chord', () => {
  it('opens neighbours once flags match the number', () => {
    const s = board(['*..', '...', '...']);
    reveal(s, 4); // centre shows 1
    expect(s.adj[4]).toBe(1);
    expect(chord(s, 4)).toBe(false); // no flag yet
    toggleFlag(s, 0);
    expect(chord(s, 4)).toBe(true);
    expect(s.status).toBe('won');
  });

  it('explodes when a flag is wrong', () => {
    const s = board(['*..', '...', '...']);
    reveal(s, 4);
    toggleFlag(s, 1);
    chord(s, 4);
    expect(s.status).toBe('lost');
    expect(s.exploded).toBe(0);
  });
});
