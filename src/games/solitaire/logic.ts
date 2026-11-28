// Klondike rules. No DOM. Cards are numbers 0–51: suit = c / 13, rank = c % 13 (0 = ace).
// Suits: 0 spades, 1 hearts, 2 diamonds, 3 clubs. Foundation i holds suit i.

export const suitOf = (c: number) => Math.floor(c / 13);
export const rankOf = (c: number) => c % 13;
export const isRed = (c: number) => suitOf(c) === 1 || suitOf(c) === 2;

export interface Column {
  down: number[];
  up: number[];
}

export interface State {
  stock: number[];
  waste: number[];
  foundations: number[][];
  tableau: Column[];
  drawCount: 1 | 3;
  moves: number;
}

export type From =
  | { pile: 'waste' }
  | { pile: 'tab'; col: number; index: number } // index into column.up
  | { pile: 'found'; f: number };

export type To = { pile: 'tab'; col: number } | { pile: 'found' };

export type Rng = () => number;

export function deal(drawCount: 1 | 3, rng: Rng = Math.random): State {
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const tableau: Column[] = [];
  for (let col = 0; col < 7; col++) {
    const down = deck.splice(0, col);
    const up = deck.splice(0, 1);
    tableau.push({ down, up });
  }
  return { stock: deck, waste: [], foundations: [[], [], [], []], tableau, drawCount, moves: 0 };
}

const clone = (s: State): State => structuredClone(s);

/** The cards a move would pick up. */
export function picked(s: State, from: From): number[] {
  switch (from.pile) {
    case 'waste': return s.waste.length ? [s.waste[s.waste.length - 1]] : [];
    case 'found': { const f = s.foundations[from.f]; return f.length ? [f[f.length - 1]] : []; }
    case 'tab': return s.tableau[from.col].up.slice(from.index);
  }
}

export function fitsTableau(s: State, card: number, col: number): boolean {
  const up = s.tableau[col].up;
  if (!up.length) return s.tableau[col].down.length === 0 && rankOf(card) === 12;
  const top = up[up.length - 1];
  return isRed(top) !== isRed(card) && rankOf(top) === rankOf(card) + 1;
}

export function fitsFoundation(s: State, card: number): boolean {
  return s.foundations[suitOf(card)].length === rankOf(card);
}

export function canMove(s: State, from: From, to: To): boolean {
  const cards = picked(s, from);
  if (!cards.length) return false;
  if (to.pile === 'found') return cards.length === 1 && from.pile !== 'found' && fitsFoundation(s, cards[0]);
  if (from.pile === 'tab' && from.col === to.col) return false;
  return fitsTableau(s, cards[0], to.col);
}

/** Applies a move (flipping any newly exposed card). Returns null if illegal. */
export function move(s: State, from: From, to: To): State | null {
  if (!canMove(s, from, to)) return null;
  const n = clone(s);
  let cards: number[];
  if (from.pile === 'waste') cards = [n.waste.pop()!];
  else if (from.pile === 'found') cards = [n.foundations[from.f].pop()!];
  else {
    const col = n.tableau[from.col];
    cards = col.up.splice(from.index);
    if (!col.up.length && col.down.length) col.up.push(col.down.pop()!);
  }
  if (to.pile === 'found') n.foundations[suitOf(cards[0])].push(cards[0]);
  else n.tableau[to.col].up.push(...cards);
  n.moves++;
  return n;
}

/** Turns cards from the stock, or recycles the waste when the stock is empty. */
export function draw(s: State): State | null {
  if (!s.stock.length && !s.waste.length) return null;
  const n = clone(s);
  if (!n.stock.length) {
    n.stock = n.waste.reverse();
    n.waste = [];
  } else {
    const k = Math.min(n.drawCount, n.stock.length);
    for (let i = 0; i < k; i++) n.waste.push(n.stock.pop()!);
  }
  n.moves++;
  return n;
}

/** Where a tap on a card should send it, or null if nowhere useful. */
export function bestTarget(s: State, from: From): To | null {
  const cards = picked(s, from);
  if (!cards.length) return null;
  if (cards.length === 1 && from.pile !== 'found' && canMove(s, from, { pile: 'found' })) return { pile: 'found' };

  const options: { to: To; score: number }[] = [];
  for (let col = 0; col < 7; col++) {
    const to: To = { pile: 'tab', col };
    if (!canMove(s, from, to)) continue;
    const empty = s.tableau[col].up.length === 0;
    let score = empty ? 1 : 3;
    if (from.pile === 'tab') {
      const src = s.tableau[from.col];
      const exposesDown = from.index === 0 && src.down.length > 0;
      // Moving a king off an otherwise-empty column into another empty one is pointless.
      if (empty && from.index === 0 && src.down.length === 0) continue;
      if (exposesDown) score += 4;
    }
    options.push({ to, score });
  }
  options.sort((a, b) => b.score - a.score);
  return options[0]?.to ?? null;
}

export function isWon(s: State): boolean {
  return s.foundations.every((f) => f.length === 13);
}

/** Everything is face up and dealt, so the game can finish itself. */
export function canAutoComplete(s: State): boolean {
  return !isWon(s) && !s.stock.length && !s.waste.length && s.tableau.every((c) => !c.down.length);
}

/** The next card to send home during auto-complete (lowest rank first). */
export function autoStep(s: State): State | null {
  let best: { from: From; rank: number } | null = null;
  s.tableau.forEach((c, col) => {
    if (!c.up.length) return;
    const card = c.up[c.up.length - 1];
    if (fitsFoundation(s, card) && (!best || rankOf(card) < best.rank)) {
      best = { from: { pile: 'tab', col, index: c.up.length - 1 }, rank: rankOf(card) };
    }
  });
  return best ? move(s, (best as { from: From }).from, { pile: 'found' }) : null;
}
