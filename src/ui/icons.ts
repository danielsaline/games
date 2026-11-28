import { pixelSvg } from './pixel';

// Original pixel-art icons. Grids are kept small and scaled up with CSS.

const FACE_RING = [
  '....kkkkkk....',
  '..kkyyyyyykk..',
  '.kyyyyyyyyyyk.',
  '.kyyyyyyyyyyk.',
  'kyyyyyyyyyyyyk',
  'kyyyyyyyyyyyyk',
  'kyyyyyyyyyyyyk',
  'kyyyyyyyyyyyyk',
  'kyyyyyyyyyyyyk',
  'kyyyyyyyyyyyyk',
  '.kyyyyyyyyyyk.',
  '.kyyyyyyyyyyk.',
  '..kkyyyyyykk..',
  '....kkkkkk....',
];

/** Paint features onto the face ring. Each feature: [row, col, string]. */
function face(features: [number, number, string][]): string {
  const rows = FACE_RING.map((r) => r.split(''));
  for (const [y, x, s] of features) {
    s.split('').forEach((ch, i) => { if (ch !== ' ') rows[y][x + i] = ch; });
  }
  return pixelSvg(rows.map((r) => r.join('')));
}

export const ICONS = {
  smile: face([
    [4, 4, 'k'], [4, 9, 'k'],
    [5, 4, 'k'], [5, 9, 'k'],
    [8, 3, 'k      k'],
    [9, 4, 'k    k'],
    [10, 5, 'kkkk'],
  ]),
  cool: face([
    [4, 2, 'kkkkkkkkkk'],
    [5, 3, 'kkk  kkk'],
    [6, 4, 'k    k'],
    [9, 4, 'k    k'],
    [10, 5, 'kkkk'],
  ]),
  dead: face([
    [3, 3, 'k k  k k'],
    [4, 4, 'k    k'],
    [5, 3, 'k k  k k'],
    [9, 5, 'kkkk'],
    [10, 4, 'k    k'],
  ]),
  close: pixelSvg([
    'kk....kk',
    'kkk..kkk',
    '.kkkkkk.',
    '..kkkk..',
    '..kkkk..',
    '.kkkkkk.',
    'kkk..kkk',
    'kk....kk',
  ]),
  undo: pixelSvg([
    '...k........',
    '..kk........',
    '.kkkkkkkk...',
    'kkkkkkkkkk..',
    '.kkkkkkkkkk.',
    '..kk.....kk.',
    '...k.....kk.',
    '.........kk.',
    '........kkk.',
    '....kkkkkk..',
    '....kkkkk...',
  ]),
  play: pixelSvg([
    'kk......',
    'kkkk....',
    'kkkkkk..',
    'kkkkkkkk',
    'kkkkkkkk',
    'kkkkkk..',
    'kkkk....',
    'kk......',
  ]),
  crown: pixelSvg([
    'k....kk....k',
    'kk..kyyk..kk',
    'kyk.kyyk.kyk',
    'kyykyyyykyyk',
    'kyyyyyyyyyyk',
    'kyyyyyyyyyyk',
    'kkkkkkkkkkkk',
  ]),
} as const;
