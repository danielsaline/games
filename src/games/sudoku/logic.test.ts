import { describe, expect, it } from 'vitest';
import { countSolutions, generate, grade, PEERS, randomSolution, solvesWith, UNITS, type Level } from './logic';

const parse = (s: string) => s.replace(/\s/g, '').split('').map((ch) => (ch === '.' ? 0 : Number(ch)));

function seeded(seed: number) {
  let x = seed;
  return () => ((x = (x * 16807) % 2147483647) / 2147483647);
}

function isValidSolution(g: number[]) {
  return UNITS.every((u) => new Set(u.map((i) => g[i])).size === 9) && g.every((v) => v >= 1 && v <= 9);
}

describe('geometry', () => {
  it('gives every cell 20 peers', () => {
    expect(PEERS.every((p) => p.length === 20)).toBe(true);
  });
});

describe('solver', () => {
  it('builds valid random solutions', () => {
    expect(isValidSolution(randomSolution(seeded(3)))).toBe(true);
  });

  it('counts unique and multiple solutions', () => {
    const easy = parse(`
      53..7....
      6..195...
      .98....6.
      8...6...3
      4..8.3..1
      7...2...6
      .6....28.
      ...419..5
      ....8..79`);
    expect(countSolutions(easy)).toBe(1);
    expect(countSolutions(Array(81).fill(0))).toBe(2);
  });
});

describe('grader', () => {
  it('rates a singles-only puzzle as easy', () => {
    const easy = parse(`
      53..7....
      6..195...
      .98....6.
      8...6...3
      4..8.3..1
      7...2...6
      .6....28.
      ...419..5
      ....8..79`);
    expect(grade(easy)).toBe(1);
  });

  it('rates a famously hard puzzle as expert', () => {
    // Arto Inkala's "world's hardest" puzzle needs far more than basic techniques.
    const hard = parse(`
      8........
      ..36.....
      .7..9.2..
      .5...7...
      ....457..
      ...1...3.
      ..1....68
      ..85...1.
      .9....4..`);
    expect(solvesWith(hard, 3)).toBe(false);
    expect(grade(hard)).toBe(4);
  });
});

describe('generator', () => {
  it.each([1, 2, 3] as Level[])('makes unique puzzles that grade exactly level %i', (level) => {
    const rng = seeded(100 + level);
    for (let k = 0; k < 3; k++) {
      const { puzzle, solution } = generate(level, rng);
      expect(countSolutions(puzzle)).toBe(1);
      expect(grade(puzzle)).toBe(level);
      expect(isValidSolution(solution)).toBe(true);
      puzzle.forEach((v, i) => { if (v) expect(v).toBe(solution[i]); });
    }
  });
});
