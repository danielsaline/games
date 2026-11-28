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
  oh: face([
    [4, 4, 'k'], [4, 9, 'k'],
    [5, 4, 'k'], [5, 9, 'k'],
    [8, 6, 'kk'],
    [9, 5, 'k  k'],
    [10, 5, 'k  k'],
    [11, 6, 'kk'],
  ]),
  mine: pixelSvg([
    '......k......',
    '......k......',
    '..k.kkkkk.k..',
    '...kkkkkkk...',
    '..kkwwkkkkk..',
    '..kkwwkkkkk..',
    'kkkkkkkkkkkkk',
    '..kkkkkkkkk..',
    '..kkkkkkkkk..',
    '...kkkkkkk...',
    '..k.kkkkk.k..',
    '......k......',
    '......k......',
  ]),
  flag: pixelSvg([
    '.....rk.....',
    '...rrrk.....',
    '.rrrrrk.....',
    '...rrrk.....',
    '.....rk.....',
    '......k.....',
    '......k.....',
    '....kkkk....',
    '..kkkkkkkk..',
  ]),
  zoom: pixelSvg([
    '..kkkk......',
    '.kaaaak.....',
    'kaawaaak....',
    'kawaaaak....',
    'kaaaaaak....',
    'kaaaaaak....',
    '.kaaaak.....',
    '..kkkkkk....',
    '.......kk...',
    '........kk..',
    '.........kk.',
    '..........kk',
  ]),
  star: pixelSvg([
    '.....k.....',
    '....kyk....',
    '....kyk....',
    'kkkkyyykkkk',
    'kyyyyyyyyyk',
    '.kyyyyyyyk.',
    '..kyyyyyk..',
    '..kyykyyk..',
    '.kyyk.kyyk.',
    '.kyk...kyk.',
    '.kk.....kk.',
  ]),
  left: pixelSvg([
    '......kk',
    '....kkkk',
    '..kkkkkk',
    'kkkkkkkk',
    'kkkkkkkk',
    '..kkkkkk',
    '....kkkk',
    '......kk',
  ]),
  hint: pixelSvg([
    '...kkkkk...',
    '..kyyyyyk..',
    '.kyywyyyyk.',
    '.kywyyyyyk.',
    '.kyyyyyyyk.',
    '.kyyyyyyyk.',
    '..kyyyyyk..',
    '...kyyyk...',
    '...kdddk...',
    '...kgggk...',
    '...kdddk...',
    '....kkk....',
  ]),
  clock: pixelSvg([
    '...kkkkk...',
    '..kwwwwwk..',
    '.kwwwkwwwk.',
    'kwwwwkwwwwk',
    'kwwwwkwwwwk',
    'kwwwwkkkwwk',
    'kwwwwwwwwwk',
    'kwwwwwwwwwk',
    '.kwwwwwwwk.',
    '..kwwwwwk..',
    '...kkkkk...',
  ]),
  check: pixelSvg([
    '..........kk',
    '.........kkk',
    '........kkk.',
    'kk.....kkk..',
    'kkk...kkk...',
    '.kkk.kkk....',
    '..kkkkk.....',
    '...kkk......',
  ]),
  chart: pixelSvg([
    '.........kk.',
    '.........kk.',
    '.....kk..kk.',
    '.....kk..kk.',
    '.kk..kk..kk.',
    '.kk..kk..kk.',
    '.kk..kk..kk.',
    'kkkkkkkkkkkk',
  ]),
  gear: pixelSvg([
    '....kkkk....',
    '.kk.kddk.kk.',
    '.kdkkddkkdk.',
    '..kddddddk..',
    'kkkdkkkkdkkk',
    'kdddk..kdddk',
    'kdddk..kdddk',
    'kkkdkkkkdkkk',
    '..kddddddk..',
    '.kdkkddkkdk.',
    '.kk.kddk.kk.',
    '....kkkk....',
  ]),
  trash: pixelSvg([
    '...kkkkk...',
    'kkkkkkkkkkk',
    '.kgggggggk.',
    '.kgkgkgkgk.',
    '.kgkgkgkgk.',
    '.kgkgkgkgk.',
    '.kgkgkgkgk.',
    '.kgggggggk.',
    '..kkkkkkk..',
  ]),
  warn: pixelSvg([
    '.....k.....',
    '....kyk....',
    '....kyk....',
    '...kykyk...',
    '...kykyk...',
    '..kyykyyk..',
    '..kyykyyk..',
    '.kyyyyyyyk.',
    '.kyyykyyyk.',
    'kkkkkkkkkkk',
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

/** A little grid pictogram (cols × rows cells) used to pick a board size. */
export function gridIcon(cols: number, rows: number, cell: number): string {
  const w = cols * (cell + 1) + 1;
  const h = rows * (cell + 1) + 1;
  const out: string[] = [];
  for (let y = 0; y < h; y++) {
    let row = '';
    for (let x = 0; x < w; x++) row += x % (cell + 1) === 0 || y % (cell + 1) === 0 ? 'k' : 'w';
    out.push(row);
  }
  return pixelSvg(out);
}

/** Four ascending bars with the first `n` filled: a difficulty level. */
export function tierIcon(n: number): string {
  const H = 11;
  const rows: string[] = [];
  for (let y = 0; y < H; y++) {
    let row = '';
    for (let bar = 0; bar < 4; bar++) {
      const height = 5 + bar * 2;
      const on = y >= H - height;
      const ch = !on ? '.' : bar < n ? 'k' : 'd';
      row += ch + ch + (bar < 3 ? '.' : '');
    }
    rows.push(row);
  }
  return pixelSvg(rows);
}
