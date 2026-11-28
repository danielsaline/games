import { describe, expect, it } from 'vitest';
import { autoStep, bestTarget, canAutoComplete, deal, draw, isWon, move, type State } from './logic';

// Card helpers: suit 0 spades, 1 hearts, 2 diamonds, 3 clubs; rank 0 = ace.
const c = (suit: number, rank: number) => suit * 13 + rank;
const S = 0, H = 1, D = 2, C = 3;

function empty(): State {
  return {
    stock: [], waste: [], foundations: [[], [], [], []],
    tableau: Array.from({ length: 7 }, () => ({ down: [], up: [] })),
    drawCount: 1, moves: 0,
  };
}

describe('deal', () => {
  it('lays out 28 tableau cards and 24 in the stock', () => {
    const s = deal(1);
    s.tableau.forEach((col, i) => {
      expect(col.down).toHaveLength(i);
      expect(col.up).toHaveLength(1);
    });
    expect(s.stock).toHaveLength(24);
    const all = [...s.stock, ...s.tableau.flatMap((t) => [...t.down, ...t.up])];
    expect(new Set(all).size).toBe(52);
  });
});

describe('draw', () => {
  it('turns three at a time and recycles the waste in order', () => {
    const s = empty();
    s.drawCount = 3;
    s.stock = [1, 2, 3, 4];
    const a = draw(s)!;
    expect(a.waste).toEqual([4, 3, 2]);
    const b = draw(a)!;
    expect(b.waste).toEqual([4, 3, 2, 1]);
    const r = draw(b)!;
    expect(r.stock).toEqual([1, 2, 3, 4]);
    expect(r.waste).toEqual([]);
    expect(r.moves).toBe(3);
  });
});

describe('moves', () => {
  it('stacks alternating colours one rank down and flips the exposed card', () => {
    const s = empty();
    s.tableau[0] = { down: [c(C, 4)], up: [c(H, 6)] };
    s.tableau[1] = { down: [], up: [c(S, 7)] };
    const n = move(s, { pile: 'tab', col: 0, index: 0 }, { pile: 'tab', col: 1 })!;
    expect(n.tableau[1].up).toEqual([c(S, 7), c(H, 6)]);
    expect(n.tableau[0].up).toEqual([c(C, 4)]);
    expect(n.tableau[0].down).toEqual([]);
  });

  it('rejects same colour and empty columns for non-kings', () => {
    const s = empty();
    s.waste = [c(C, 6)];
    s.tableau[1] = { down: [], up: [c(S, 7)] };
    expect(move(s, { pile: 'waste' }, { pile: 'tab', col: 1 })).toBeNull();
    expect(move(s, { pile: 'waste' }, { pile: 'tab', col: 2 })).toBeNull();
  });

  it('builds foundations by suit from the ace', () => {
    const s = empty();
    s.waste = [c(D, 1), c(D, 0)];
    const a = move(s, { pile: 'waste' }, { pile: 'found' })!;
    const b = move(a, { pile: 'waste' }, { pile: 'found' })!;
    expect(b.foundations[D]).toEqual([c(D, 0), c(D, 1)]);
  });
});

describe('bestTarget', () => {
  it('prefers the foundation, then a move that uncovers a card', () => {
    const s = empty();
    s.foundations[H] = [c(H, 0)];
    s.waste = [c(H, 1)];
    expect(bestTarget(s, { pile: 'waste' })).toEqual({ pile: 'found' });

    const t = empty();
    t.tableau[0] = { down: [], up: [c(S, 9)] };
    t.tableau[1] = { down: [], up: [c(C, 9)] };
    t.tableau[2] = { down: [5], up: [c(H, 8)] };
    expect(bestTarget(t, { pile: 'tab', col: 2, index: 0 })).toEqual({ pile: 'tab', col: 0 });
  });

  it('does not shuffle a bare king between empty columns', () => {
    const s = empty();
    s.tableau[0] = { down: [], up: [c(S, 12)] };
    expect(bestTarget(s, { pile: 'tab', col: 0, index: 0 })).toBeNull();
  });
});

describe('auto-complete', () => {
  it('finishes a fully face-up game', () => {
    let s = empty();
    for (let suit = 0; suit < 4; suit++) {
      s.tableau[suit].up = Array.from({ length: 13 }, (_, i) => c(suit, 12 - i));
    }
    expect(canAutoComplete(s)).toBe(true);
    let steps = 0;
    while (!isWon(s)) { s = autoStep(s)!; steps++; }
    expect(steps).toBe(52);
  });
});
