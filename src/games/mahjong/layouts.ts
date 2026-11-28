// Tile layouts, built for a portrait phone. Coordinates are in half-tile
// units: a tile at (x, y, z) covers x..x+1 horizontally and y..y+1 vertically.

export interface Pos {
  x: number;
  y: number;
  z: number;
}

export interface Layout {
  id: string;
  name: string;
  positions: Pos[];
}

/** One layer: a pattern of 'X' on a full-tile grid, shifted by (ox, oy) half units. */
function layer(z: number, ox: number, oy: number, rows: string[]): Pos[] {
  const out: Pos[] = [];
  rows.forEach((row, r) => row.split('').forEach((ch, c) => {
    if (ch === 'X') out.push({ x: ox + c * 2, y: oy + r * 2, z });
  }));
  return out;
}

const rect = (w: number, h: number) => Array.from({ length: h }, () => 'X'.repeat(w));

const pyramid: Layout = {
  id: 'pyramid',
  name: 'Pyramid',
  positions: [
    ...layer(0, 0, 0, rect(6, 8)),
    ...layer(1, 2, 2, rect(4, 6)),
    ...layer(2, 4, 4, rect(2, 4)),
  ],
};

const cross: Layout = {
  id: 'cross',
  name: 'Cross',
  positions: [
    ...layer(0, 0, 0, [
      '..XXX..',
      '..XXX..',
      '..XXX..',
      'XXXXXXX',
      'XXXXXXX',
      'XXXXXXX',
      '..XXX..',
      '..XXX..',
      '..XXX..',
    ]),
    ...layer(1, 2, 2, [
      '.XXX.',
      '.XXX.',
      'XXXXX',
      'XXXXX',
      'XXXXX',
      '.XXX.',
      '.XXX.',
    ]),
    { x: 6, y: 7, z: 2 },
    { x: 6, y: 9, z: 2 },
  ],
};

const castle: Layout = {
  id: 'castle',
  name: 'Castle',
  positions: [
    ...layer(0, 0, 0, rect(6, 9)),
    ...layer(1, 0, 0, rect(2, 2)),
    ...layer(1, 8, 0, rect(2, 2)),
    ...layer(1, 0, 14, rect(2, 2)),
    ...layer(1, 8, 14, rect(2, 2)),
    { x: 1, y: 1, z: 2 },
    { x: 9, y: 1, z: 2 },
    { x: 1, y: 15, z: 2 },
    { x: 9, y: 15, z: 2 },
  ],
};

/** The classic 144-tile turtle, turned on its side to fit a tall screen. */
const turtle: Layout = (() => {
  const wide: Pos[] = [
    ...layer(0, 2, 0, [
      'XXXXXXXXXXXX',
      '..XXXXXXXX..',
      '.XXXXXXXXXX.',
      'XXXXXXXXXXXX',
      'XXXXXXXXXXXX',
      '.XXXXXXXXXX.',
      '..XXXXXXXX..',
      'XXXXXXXXXXXX',
    ]),
    { x: 0, y: 7, z: 0 },
    { x: 26, y: 7, z: 0 },
    { x: 28, y: 7, z: 0 },
    ...layer(1, 8, 2, rect(6, 6)),
    ...layer(2, 10, 4, rect(4, 4)),
    ...layer(3, 12, 6, rect(2, 2)),
    { x: 13, y: 7, z: 4 },
  ];
  return { id: 'turtle', name: 'Turtle', positions: wide.map((p) => ({ x: p.y, y: p.x, z: p.z })) };
})();

export const LAYOUTS: Layout[] = [pyramid, cross, castle, turtle];
