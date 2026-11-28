// Original pixel-art tile faces on a 10×13 grid, built from small parts.

import { pixelSvg } from '../../ui/pixel';

const W = 10;
const H = 13;

type Canvas = string[][];
const blank = (): Canvas => Array.from({ length: H }, () => Array(W).fill('.'));
const stamp = (c: Canvas, x: number, y: number, rows: string[], color?: string) => {
  rows.forEach((row, dy) => row.split('').forEach((ch, dx) => {
    if (ch === '.') return;
    const yy = y + dy;
    const xx = x + dx;
    if (yy >= 0 && yy < H && xx >= 0 && xx < W) c[yy][xx] = color ?? ch;
  }));
};
const done = (c: Canvas) => pixelSvg(c.map((r) => r.join('')));

const DIGITS = [
  ['.k.', 'kk.', '.k.', '.k.', 'kkk'],
  ['kk.', '..k', '.k.', 'k..', 'kkk'],
  ['kk.', '..k', '.k.', '..k', 'kk.'],
  ['k.k', 'k.k', 'kkk', '..k', '..k'],
  ['kkk', 'k..', 'kk.', '..k', 'kk.'],
  ['.kk', 'k..', 'kkk', 'k.k', 'kkk'],
  ['kkk', '..k', '.k.', '.k.', '.k.'],
  ['kkk', 'k.k', 'kkk', 'k.k', 'kkk'],
  ['kkk', 'k.k', 'kkk', '..k', 'kk.'],
];

const LETTERS: Record<string, string[]> = {
  E: ['kkkkk', 'k....', 'k....', 'kkkk.', 'k....', 'k....', 'kkkkk'],
  S: ['.kkkk', 'k....', 'k....', '.kkk.', '....k', '....k', 'kkkk.'],
  W: ['k...k', 'k...k', 'k...k', 'k.k.k', 'k.k.k', 'kk.kk', 'k...k'],
  N: ['k...k', 'kk..k', 'k.k.k', 'k.k.k', 'k..kk', 'k...k', 'k...k'],
};

/** 3×3 slot grid for pips: column x and row y origins. */
const SLOT_X = [1, 4, 7];
const SLOT_Y = [1, 5, 9];
const PIP_SLOTS: [number, number][][] = [
  [[1, 1]],
  [[1, 0], [1, 2]],
  [[0, 0], [1, 1], [2, 2]],
  [[0, 0], [2, 0], [0, 2], [2, 2]],
  [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]],
  [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]],
  [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [2, 2]],
  [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]],
  [[0, 0], [1, 0], [2, 0], [0, 1], [1, 1], [2, 1], [0, 2], [1, 2], [2, 2]],
];

function dots(n: number): string {
  const c = blank();
  if (n === 1) {
    stamp(c, 2, 3, ['.rrrr.', 'rbbbbr', 'rbwwbr', 'rbwwbr', 'rbbbbr', '.rrrr.']);
    return done(c);
  }
  for (const [sx, sy] of PIP_SLOTS[n - 1]) stamp(c, SLOT_X[sx], SLOT_Y[sy] + 1, ['bb', 'bb']);
  return done(c);
}

function bamboo(n: number): string {
  const c = blank();
  if (n === 1) {
    stamp(c, 3, 1, ['.ll.', 'leel', '.ee.', '.ee.', 'llll', '.ee.', '.ee.', 'llll', '.ee.', '.ee.', 'leel']);
    return done(c);
  }
  for (const [sx, sy] of PIP_SLOTS[n - 1]) stamp(c, SLOT_X[sx], SLOT_Y[sy], ['ll', 'ee', 'ee']);
  return done(c);
}

function character(n: number): string {
  const c = blank();
  stamp(c, 3, 1, DIGITS[n - 1], 'r');
  stamp(c, 1, 7, ['kkkkkkkk', '...kk...', '.kkkkkk.', '.k....k.', 'kk....kk']);
  return done(c);
}

function wind(letter: string): string {
  const c = blank();
  stamp(c, 2, 3, LETTERS[letter], 'k');
  return done(c);
}

const DRAGONS = [
  // red: thick red frame with a bar
  () => { const c = blank(); stamp(c, 1, 1, ['rrrrrrrr', 'rr....rr', 'rr.rr.rr', 'rr.rr.rr', 'rr.rr.rr', 'rr.rr.rr', 'rr.rr.rr', 'rr.rr.rr', 'rr....rr', 'rr....rr', 'rrrrrrrr']); return done(c); },
  // green: diamond
  () => { const c = blank(); stamp(c, 1, 2, ['....ee....', '...eeee...', '..eelle...', '.eelllee..', 'eellllee..', '.eelllee..', '..eelle...', '...eeee...', '....ee....'].map((r) => r.slice(0, 8))); return done(c); },
  // white: blue double frame
  () => { const c = blank(); stamp(c, 1, 1, ['bbbbbbbb', 'b......b', 'b.bbbb.b', 'b.b..b.b', 'b.b..b.b', 'b.b..b.b', 'b.b..b.b', 'b.b..b.b', 'b.bbbb.b', 'b......b', 'bbbbbbbb']); return done(c); },
];

const FLOWER = ['..cc..', '.cccc.', 'ccyycc', 'ccyycc', '.cccc.', '..cc..'];
function flower(color: string): string {
  const c = blank();
  stamp(c, 2, 1, FLOWER.map((r) => r.replace(/c/g, color)));
  stamp(c, 4, 7, ['ee', 'ee', 'eee.', '.ee.', '.ee'].map((r) => r));
  stamp(c, 2, 9, ['ll..', '.ll.']);
  return done(c);
}

const SEASON_ART = [
  ['..y..y..', '...yy...', '.yyyyyy.', 'yyyqqyyy', '.yyyyyy.', '...yy...', '..y..y..'], // sun
  ['....ee..', '..eeel..', '.eeele..', 'eeelee..', 'eelee...', '.lee....', 'l.......'], // leaf
  ['...a....', '.a.a.a..', '..aaa...', 'aaabaaa.', '..aaa...', '.a.a.a..', '...a....'], // snowflake
  ['..ooo...', '.oo.....', 'oo......', 'oo......', 'oo......', '.oo.....', '..ooo...'], // moon
];
function season(k: number): string {
  const c = blank();
  // Seasons share a navy frame so they read as a set.
  stamp(c, 0, 0, ['nnnnnnnnnn', ...Array(11).fill('n........n'), 'nnnnnnnnnn']);
  stamp(c, 1, 3, SEASON_ART[k]);
  return done(c);
}

/** SVG for every face id (0–41). */
export const FACE_SVGS: string[] = [
  ...Array.from({ length: 9 }, (_, i) => dots(i + 1)),
  ...Array.from({ length: 9 }, (_, i) => bamboo(i + 1)),
  ...Array.from({ length: 9 }, (_, i) => character(i + 1)),
  ...['E', 'S', 'W', 'N'].map(wind),
  ...DRAGONS.map((d) => d()),
  ...['r', 'f', 'q', 'p'].map(flower),
  ...[0, 1, 2, 3].map(season),
];
