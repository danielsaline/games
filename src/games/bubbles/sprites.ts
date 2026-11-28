// Pixel-art bubbles: each colour also carries its own symbol, so colours
// never have to be told apart by hue alone.

const N = 13;

export const BUBBLE_COLORS: { fill: string; dark: string; symbol: string[] }[] = [
  { fill: '#ff2020', dark: '#800000', symbol: ['.SSS.', 'S...S', 'S...S', 'S...S', '.SSS.'] }, // ring
  { fill: '#2060ff', dark: '#000080', symbol: ['SSSSS', 'S...S', 'S...S', 'S...S', 'SSSSS'] }, // square
  { fill: '#00c000', dark: '#004000', symbol: ['..S..', '.S.S.', '.S.S.', 'S...S', 'SSSSS'] }, // triangle
  { fill: '#ffff00', dark: '#808000', symbol: ['..S..', '..S..', 'SSSSS', '..S..', '..S..'] }, // plus
  { fill: '#c040c0', dark: '#400040', symbol: ['S...S', '.S.S.', '..S..', '.S.S.', 'S...S'] }, // cross
  { fill: '#00ffff', dark: '#008080', symbol: ['..S..', '.S.S.', 'S...S', '.S.S.', '..S..'] }, // diamond
];

function grid(colorIndex: number): (string | null)[][] {
  const { fill, dark, symbol } = BUBBLE_COLORS[colorIndex];
  const g: (string | null)[][] = [];
  for (let y = 0; y < N; y++) {
    const row: (string | null)[] = [];
    for (let x = 0; x < N; x++) {
      const d = Math.hypot(x - 6, y - 6);
      if (d > 6.4) row.push(null);
      else if (d > 5.3) row.push('#000');
      else row.push(fill);
    }
    g.push(row);
  }
  // highlight
  g[3][3] = '#fff'; g[3][4] = '#fff'; g[4][3] = '#fff';
  symbol.forEach((r, dy) => r.split('').forEach((ch, dx) => { if (ch === 'S') g[4 + dy][4 + dx] = dark; }));
  return g;
}

/** Renders every bubble colour to an offscreen canvas `px` device pixels wide. */
export function makeSprites(px: number): HTMLCanvasElement[] {
  return BUBBLE_COLORS.map((_, i) => {
    const c = document.createElement('canvas');
    c.width = px;
    c.height = px;
    const ctx = c.getContext('2d')!;
    const g = grid(i);
    const cell = px / N;
    g.forEach((row, y) => row.forEach((col, x) => {
      if (!col) return;
      ctx.fillStyle = col;
      ctx.fillRect(Math.floor(x * cell), Math.floor(y * cell), Math.ceil(cell), Math.ceil(cell));
    }));
    return c;
  });
}
