import { describe, expect, it } from 'vitest';
import { chooseMove } from './ai';
import { applyMove, BLACK, legalMoves, newGame, outcome, positionKey, RED, type State } from './logic';

const sq = (r: number, c: number) => r * 8 + c;

function custom(pieces: [number, number, number][], turn: 1 | -1): State {
  const board = Array(64).fill(0);
  for (const [r, c, v] of pieces) board[sq(r, c)] = v;
  return { board, turn, quiet: 0, seen: { [positionKey(board, turn)]: 1 } };
}

describe('opening', () => {
  it('has 12 pieces each and 7 moves for black', () => {
    const s = newGame();
    expect(s.board.filter((v) => v === BLACK).length).toBe(12);
    expect(s.board.filter((v) => v === RED).length).toBe(12);
    expect(legalMoves(s)).toHaveLength(7);
  });
});

describe('captures', () => {
  it('forces a capture when one exists', () => {
    const s = custom([[2, 1, BLACK], [3, 2, RED], [2, 5, BLACK]], BLACK);
    const ms = legalMoves(s);
    expect(ms).toHaveLength(1);
    expect(ms[0]).toEqual({ path: [sq(2, 1), sq(4, 3)], captures: [sq(3, 2)] });
  });

  it('chains multi-jumps to the end', () => {
    const s = custom([[0, 1, BLACK], [1, 2, RED], [3, 4, RED], [7, 0, RED]], BLACK);
    const ms = legalMoves(s);
    expect(ms).toHaveLength(1);
    expect(ms[0].path).toEqual([sq(0, 1), sq(2, 3), sq(4, 5)]);
    expect(ms[0].captures).toHaveLength(2);
  });

  it('ends the move when a man is crowned mid-jump', () => {
    // Red jumps into row 0, gets crowned, and may not continue as a king.
    const s = custom([[2, 3, RED], [1, 2, BLACK], [1, 0, BLACK], [5, 5, BLACK]], RED);
    const ms = legalMoves(s);
    expect(ms).toHaveLength(1);
    expect(ms[0].path).toEqual([sq(2, 3), sq(0, 1)]);
    const after = applyMove(s, ms[0]);
    expect(after.board[sq(0, 1)]).toBe(2 * RED);
  });
});

describe('outcomes', () => {
  it('loses when you cannot move', () => {
    const s = custom([[0, 1, BLACK], [1, 0, RED], [1, 2, RED], [2, 3, RED]], BLACK);
    expect(outcome(s)).toEqual({ winner: RED });
  });

  it('draws after 40 moves each without progress', () => {
    const s = custom([[0, 1, 2 * BLACK], [7, 6, 2 * RED]], BLACK);
    s.quiet = 80;
    expect(outcome(s)).toEqual({ draw: true });
  });

  it('draws on threefold repetition of king moves', () => {
    let s = custom([[0, 1, 2 * BLACK], [7, 6, 2 * RED]], BLACK);
    const shuffle = [[sq(0, 1), sq(1, 2)], [sq(7, 6), sq(6, 7)], [sq(1, 2), sq(0, 1)], [sq(6, 7), sq(7, 6)]];
    for (let k = 0; k < 2; k++) for (const p of shuffle) s = applyMove(s, { path: p, captures: [] });
    expect(outcome(s)).toEqual({ draw: true });
  });
});

describe('computer', () => {
  it('takes a free double jump on hard', () => {
    const s = custom([[0, 1, BLACK], [1, 2, RED], [3, 4, RED], [7, 0, RED], [6, 3, RED]], BLACK);
    expect(chooseMove(s, 3)!.captures).toHaveLength(2);
  });

  it('avoids walking into a capture on hard', () => {
    // Black man on (2,3) can go to (3,2) — where red (4,1) would jump it — or (3,4), safe.
    const s = custom([[2, 3, BLACK], [4, 1, RED], [7, 6, RED]], BLACK);
    const m = chooseMove(s, 3)!;
    expect(m.path).toEqual([sq(2, 3), sq(3, 4)]);
  });

  it('plays a full game against itself without errors', () => {
    let s = newGame();
    for (let ply = 0; ply < 300 && !outcome(s); ply++) s = applyMove(s, chooseMove(s, 1)!);
    expect(outcome(s)).not.toBeNull();
  });
});
