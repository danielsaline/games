// American checkers rules. No DOM.
//
// Board: 64 squares, index = row * 8 + col; only dark squares ((row + col) odd) are used.
// Sides: BLACK = 1 moves first, starts on rows 0–2 and moves down (+row).
//        RED = -1 starts on rows 5–7 and moves up.
// Square values: 0 empty, side * 1 = man, side * 2 = king.

export type Side = 1 | -1;
export const BLACK: Side = 1;
export const RED: Side = -1;

export interface Move {
  /** Squares visited, starting square first. */
  path: number[];
  /** Squares of captured pieces, in order. */
  captures: number[];
}

export interface State {
  board: number[];
  turn: Side;
  /** Plies since the last capture or man move (for the no-progress draw). */
  quiet: number;
  /** How often each position (board + turn) has occurred. */
  seen: Record<string, number>;
}

export const NO_PROGRESS_LIMIT = 80; // 40 moves each
export const REPETITION_LIMIT = 3;

export const rowOf = (sq: number) => sq >> 3;
export const colOf = (sq: number) => sq & 7;
export const isDark = (sq: number) => ((rowOf(sq) + colOf(sq)) & 1) === 1;
export const sideOf = (v: number): Side | 0 => (v > 0 ? 1 : v < 0 ? -1 : 0);
export const isKing = (v: number) => Math.abs(v) === 2;

export function initialBoard(): number[] {
  const b = Array(64).fill(0);
  for (let sq = 0; sq < 64; sq++) {
    if (!isDark(sq)) continue;
    if (rowOf(sq) <= 2) b[sq] = BLACK;
    else if (rowOf(sq) >= 5) b[sq] = RED;
  }
  return b;
}

export const positionKey = (board: number[], turn: Side) =>
  board.map((v) => 'rRx.bB'[v + 2]).join('') + (turn === BLACK ? 'b' : 'r');

export function newGame(): State {
  const board = initialBoard();
  return { board, turn: BLACK, quiet: 0, seen: { [positionKey(board, BLACK)]: 1 } };
}

function step(sq: number, dr: number, dc: number): number {
  const r = rowOf(sq) + dr;
  const c = colOf(sq) + dc;
  return r >= 0 && r < 8 && c >= 0 && c < 8 ? r * 8 + c : -1;
}

function dirsFor(v: number): [number, number][] {
  if (isKing(v)) return [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  const fwd = sideOf(v); // black moves +row, red moves -row
  return [[fwd, 1], [fwd, -1]];
}

const kingRow = (side: Side) => (side === BLACK ? 7 : 0);

/** All jump sequences for the piece on `from` (each continues as far as possible). */
function jumpsFrom(board: number[], from: number): Move[] {
  const v = board[from];
  const side = sideOf(v);
  const out: Move[] = [];
  const rec = (sq: number, path: number[], caps: number[], piece: number) => {
    let extended = false;
    for (const [dr, dc] of dirsFor(piece)) {
      const over = step(sq, dr, dc);
      const land = over < 0 ? -1 : step(over, dr, dc);
      if (land < 0) continue;
      if (sideOf(board[over]) !== -side || caps.includes(over)) continue;
      if (board[land] !== 0 && land !== from) continue;
      extended = true;
      const crowned = !isKing(piece) && rowOf(land) === kingRow(side as Side);
      if (crowned) out.push({ path: [...path, land], captures: [...caps, over] }); // crowning ends the move
      else rec(land, [...path, land], [...caps, over], piece);
    }
    if (!extended && caps.length) out.push({ path, captures: caps });
  };
  rec(from, [from], [], v);
  return out;
}

export function legalMoves(s: State): Move[] {
  const { board, turn } = s;
  const jumps: Move[] = [];
  for (let sq = 0; sq < 64; sq++) if (sideOf(board[sq]) === turn) jumps.push(...jumpsFrom(board, sq));
  if (jumps.length) return jumps; // captures are mandatory
  const moves: Move[] = [];
  for (let sq = 0; sq < 64; sq++) {
    const v = board[sq];
    if (sideOf(v) !== turn) continue;
    for (const [dr, dc] of dirsFor(v)) {
      const to = step(sq, dr, dc);
      if (to >= 0 && board[to] === 0) moves.push({ path: [sq, to], captures: [] });
    }
  }
  return moves;
}

export function applyMove(s: State, m: Move): State {
  const board = s.board.slice();
  const from = m.path[0];
  const to = m.path[m.path.length - 1];
  let v = board[from];
  const wasMan = !isKing(v);
  board[from] = 0;
  for (const c of m.captures) board[c] = 0;
  if (wasMan && rowOf(to) === kingRow(sideOf(v) as Side)) v *= 2;
  board[to] = v;
  const turn = -s.turn as Side;
  const progress = m.captures.length > 0 || wasMan;
  const key = positionKey(board, turn);
  // Repetition can't span an irreversible move, so start counting afresh.
  const seen = progress ? { [key]: 1 } : { ...s.seen, [key]: (s.seen[key] ?? 0) + 1 };
  return { board, turn, quiet: progress ? 0 : s.quiet + 1, seen };
}

export type Outcome = { winner: Side } | { draw: true } | null;

export function outcome(s: State): Outcome {
  if (!legalMoves(s).length) return { winner: -s.turn as Side };
  if (s.quiet >= NO_PROGRESS_LIMIT) return { draw: true };
  if ((s.seen[positionKey(s.board, s.turn)] ?? 0) >= REPETITION_LIMIT) return { draw: true };
  return null;
}

export const sameMove = (a: Move, b: Move) =>
  a.path.length === b.path.length && a.path.every((sq, i) => sq === b.path[i]);
