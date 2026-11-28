import { describe, expect, it } from 'vitest';
import {
  center, COLS, dealColor, DEAD_ROW, emptyField, EMPTY, isLost, isNarrow, neighbors, place,
  puzzleField, pushRow, trace, widthOf,
} from './logic';

describe('hex packing', () => {
  it('alternates 8 and 7 wide rows with touching neighbours', () => {
    const f = emptyField();
    expect(widthOf(f, 0)).toBe(8);
    expect(widthOf(f, 1)).toBe(7);
    // Every neighbour centre is exactly one bubble apart.
    for (const [r, c] of [[0, 0], [1, 3], [2, 7], [5, 0]] as [number, number][]) {
      const a = center(f, r, c);
      for (const [rr, cc] of neighbors(f, r, c)) {
        const b = center(f, rr, cc);
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeCloseTo(1, 5);
      }
    }
  });

  it('keeps packing consistent after pushing a row in', () => {
    const f = emptyField();
    f.rows[0][0] = 2;
    pushRow(f, 4, () => 0.5);
    expect(isNarrow(f, 0)).toBe(true);
    expect(f.rows[0]).toHaveLength(7);
    expect(f.rows[1][0]).toBe(2); // old top row moved down intact
  });
});

describe('placing', () => {
  it('pops a group of three and drops what hangs below it', () => {
    const f = emptyField();
    f.rows[0][3] = 1;
    f.rows[0][4] = 1;
    f.rows[1][3] = 2; // narrow row cell under wide 3 and 4, attached only via the 1s
    const res = place(f, [0, 5], 1);
    expect(res.popped).toHaveLength(3);
    expect(res.dropped).toHaveLength(1);
    expect(f.rows[1][3]).toBe(EMPTY);
  });

  it('just sticks when the group is smaller than three', () => {
    const f = emptyField();
    f.rows[0][0] = 1;
    const res = place(f, [0, 1], 1);
    expect(res.popped).toHaveLength(0);
    expect(f.rows[0][1]).toBe(1);
  });
});

describe('shooting', () => {
  it('sticks to the ceiling when shot straight up an empty field', () => {
    const f = emptyField();
    const t = trace(f, Math.PI / 2);
    expect(t.cell![0]).toBe(0);
    expect(t.points).toHaveLength(2);
  });

  it('bounces off a wall on a shallow shot', () => {
    const f = emptyField();
    const t = trace(f, Math.PI * 0.15);
    expect(t.points.length).toBeGreaterThan(2);
    expect(t.points[1].x).toBeCloseTo(COLS - 0.5, 5);
  });

  it('lands next to the bubble it hits', () => {
    const f = emptyField();
    for (let c = 0; c < 8; c++) f.rows[0][c] = 0;
    const t = trace(f, Math.PI / 2);
    expect(t.cell![0]).toBe(1);
  });
});

describe('rules', () => {
  it('loses when a bubble reaches the dead row, counting the dropped ceiling', () => {
    const f = emptyField();
    f.rows[DEAD_ROW - 3][0] = 0;
    expect(isLost(f)).toBe(false);
    f.ceiling = 3;
    expect(isLost(f)).toBe(true);
  });

  it('only deals colours still on the board', () => {
    const f = emptyField();
    f.rows[0][0] = 4;
    expect(dealColor(f, 6, Math.random)).toBe(4);
  });

  it('builds the same puzzle every time', () => {
    expect(JSON.stringify(puzzleField(7))).toBe(JSON.stringify(puzzleField(7)));
  });
});
