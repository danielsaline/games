// Computer opponent: alpha-beta search with iterative deepening, plus a
// capture extension at the leaves so it doesn't stop mid-exchange.

import { applyMove, isKing, legalMoves, rowOf, colOf, sideOf, BLACK, type Move, type Side, type State } from './logic';

export type Level = 1 | 2 | 3;

const SETTINGS: Record<Level, { depth: number; timeMs: number; noise: number }> = {
  1: { depth: 2, timeMs: 200, noise: 60 },
  2: { depth: 5, timeMs: 400, noise: 8 },
  3: { depth: 12, timeMs: 900, noise: 0 },
};

const WIN = 100000;

/** Score from black's point of view. */
function evaluate(board: number[]): number {
  let score = 0;
  for (let sq = 0; sq < 64; sq++) {
    const v = board[sq];
    if (!v) continue;
    const side = sideOf(v);
    let val: number;
    if (isKing(v)) {
      val = 160;
      // Kings like the centre.
      const c = colOf(sq);
      const r = rowOf(sq);
      val += 6 - (Math.abs(3.5 - c) + Math.abs(3.5 - r));
    } else {
      const advance = side === BLACK ? rowOf(sq) : 7 - rowOf(sq);
      val = 100 + advance * 3;
      // Keeping the back row guarded stops easy kings.
      if (advance === 0) val += 6;
      const c = colOf(sq);
      if (c >= 2 && c <= 5) val += 2;
    }
    score += side * val;
  }
  return score;
}

class Timeout extends Error {}

export function chooseMove(s: State, level: Level, rng: () => number = Math.random): Move | null {
  const moves = legalMoves(s);
  if (!moves.length) return null;
  if (moves.length === 1) return moves[0];

  const { depth: maxDepth, timeMs, noise } = SETTINGS[level];
  const deadline = performance.now() + timeMs;
  const me = s.turn;
  let nodes = 0;

  const search = (st: State, depth: number, alpha: number, beta: number, ply: number): number => {
    if ((++nodes & 1023) === 0 && performance.now() > deadline) throw new Timeout();
    const ms = legalMoves(st);
    if (!ms.length) return -(WIN - ply); // side to move has lost
    const capturing = ms[0].captures.length > 0;
    if (depth <= 0 && (!capturing || depth < -6)) return st.turn * evaluate(st.board);
    let best = -Infinity;
    for (const m of ms) {
      const v = -search(applyMove(st, m), depth - 1, -beta, -alpha, ply + 1);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  };

  // Iterative deepening; keep the last fully searched result.
  let scored: { m: Move; v: number }[] = moves.map((m) => ({ m, v: 0 }));
  try {
    for (let d = 1; d <= maxDepth; d++) {
      const next: { m: Move; v: number }[] = [];
      for (const { m } of scored) {
        next.push({ m, v: -search(applyMove(s, m), d - 1, -Infinity, Infinity, 1) });
      }
      next.sort((a, b) => b.v - a.v);
      scored = next;
      if (scored[0].v > WIN / 2) break; // found a forced win
    }
  } catch (e) {
    if (!(e instanceof Timeout)) throw e;
  }

  // Easier levels pick randomly among moves close to the best.
  const top = scored[0].v;
  const pool = scored.filter((x) => x.v >= top - noise);
  void me;
  return pool[Math.floor(rng() * pool.length)].m;
}

export type { Side };
