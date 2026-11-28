// Renders pixel-art grids (one string per row, one char per pixel) as crisp SVG.
// '.' or ' ' is transparent; every other char is looked up in the palette.

export const PALETTE: Record<string, string> = {
  k: '#000000', // black
  w: '#ffffff', // white
  s: '#dfdfdf', // light silver
  g: '#c0c0c0', // silver
  d: '#808080', // dark grey
  r: '#ff0000', // red
  m: '#800000', // maroon
  y: '#ffff00', // yellow
  o: '#808000', // olive
  l: '#00ff00', // lime
  e: '#008000', // green
  a: '#00ffff', // aqua
  t: '#008080', // teal
  b: '#0000ff', // blue
  n: '#000080', // navy
  f: '#ff00ff', // fuchsia
  p: '#800080', // purple
  q: '#ff8000', // orange
};

export function pixelSvg(rows: string[], extraPalette: Record<string, string> = {}): string {
  const pal = { ...PALETTE, ...extraPalette };
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  let rects = '';
  rows.forEach((row, y) => {
    // Merge horizontal runs of the same colour into one rect.
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      if (ch === '.' || ch === ' ') { x++; continue; }
      let end = x + 1;
      while (end < row.length && row[end] === ch) end++;
      const fill = pal[ch];
      if (!fill) throw new Error(`pixelSvg: unknown palette key "${ch}"`);
      rects += `<rect x="${x}" y="${y}" width="${end - x}" height="1" fill="${fill}"/>`;
      x = end;
    }
  });
  return `<svg class="px" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}
