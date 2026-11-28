// Original pixel-art card pieces: suit glyphs, DOM card faces, and a canvas
// painter for the win animation.

import { pixelSvg } from '../../ui/pixel';
import { isRed, rankOf, suitOf } from './logic';

export const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

const SUIT_GRIDS: string[][] = [
  // spades
  ['...k...', '..kkk..', '.kkkkk.', 'kkkkkkk', 'kkkkkkk', '...k...', '..kkk..'],
  // hearts
  ['.rr.rr.', 'rrrrrrr', 'rrrrrrr', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'],
  // diamonds
  ['...r...', '..rrr..', '.rrrrr.', 'rrrrrrr', '.rrrrr.', '..rrr..', '...r...'],
  // clubs
  ['..kkk..', '..kkk..', 'kkkkkkk', 'kkkkkkk', 'kk.k.kk', '...k...', '..kkk..'],
];

export const SUIT_SVGS = SUIT_GRIDS.map((g) => pixelSvg(g));
/** Faint suit for empty foundation slots. */
export const SUIT_GHOSTS = SUIT_GRIDS.map((g) => pixelSvg(g.map((r) => r.replace(/[kr]/g, 'd'))));

export function cardFace(card: number): HTMLElement {
  const el = document.createElement('div');
  el.className = `card ${isRed(card) ? 'red' : 'black'}`;
  el.dataset.card = String(card);
  el.innerHTML =
    `<div class="card-face"><div class="card-corner"><span class="card-rank">${RANKS[rankOf(card)]}</span>` +
    `<span class="card-suit">${SUIT_SVGS[suitOf(card)]}</span></div>` +
    `<div class="card-pip">${SUIT_SVGS[suitOf(card)]}</div></div><div class="card-back"></div>`;
  return el;
}

/** Paints a card onto a canvas (used by the bouncing win animation). */
export function paintCard(ctx: CanvasRenderingContext2D, card: number, x: number, y: number, w: number, h: number) {
  x = Math.round(x);
  y = Math.round(y);
  ctx.fillStyle = '#000';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#fff';
  ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
  const red = isRed(card);
  ctx.fillStyle = red ? '#ff0000' : '#000';
  const fs = Math.round(w * 0.26);
  ctx.font = `${fs}px Silkscreen, monospace`;
  ctx.textBaseline = 'top';
  ctx.fillText(RANKS[rankOf(card)], x + 4, y + 3);
  const grid = SUIT_GRIDS[suitOf(card)];
  const px = Math.max(1, Math.floor(w / 14));
  const gx = x + Math.round((w - 7 * px * 2) / 2);
  const gy = y + Math.round((h - 7 * px * 2) / 2) + 3;
  grid.forEach((row, ry) => row.split('').forEach((ch, rx) => {
    if (ch === '.') return;
    ctx.fillRect(gx + rx * px * 2, gy + ry * px * 2, px * 2, px * 2);
  }));
}

/** Small pictogram of n fanned cards (draw-1 / draw-3 toggle). */
export function miniCards(n: number): string {
  const W = 7 + (n - 1) * 3;
  const H = 10 + (n - 1) * 1;
  const g = Array.from({ length: H }, () => Array(W).fill('.'));
  for (let k = 0; k < n; k++) {
    const ox = k * 3;
    const oy = (n - 1 - k) * 1;
    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 7; x++) {
        g[oy + y][ox + x] = y === 0 || y === 9 || x === 0 || x === 6 ? 'k' : 'w';
      }
    }
  }
  return pixelSvg(g.map((r) => r.join('')));
}

export const FAST_FORWARD = pixelSvg([
  'k.....k.....',
  'kk....kk....',
  'kkk...kkk...',
  'kkkk..kkkk..',
  'kkkk..kkkk..',
  'kkk...kkk...',
  'kk....kk....',
  'k.....k.....',
]);

export const RECYCLE = pixelSvg([
  '...kkkk.....',
  '..kk..kk....',
  '.kk....kk...',
  'kk......kk..',
  'kk....kkkkkk',
  'kk.....kkkk.',
  'kk......kk..',
  '.kk.........',
  '..kk....kk..',
  '...kkkkkk...',
]);

export const SOLITAIRE_ICON = (() => {
  const g: string[][] = Array.from({ length: 15 }, () => Array(15).fill('.'));
  const rect = (x0: number, y0: number, x1: number, y1: number, fill: (x: number, y: number) => string) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) g[y][x] = fill(x, y);
  };
  rect(0, 0, 8, 11, (x, y) => (x === 0 || y === 0 || x === 8 || y === 11 ? 'k' : (x + y) % 2 ? 'n' : 'b'));
  rect(5, 3, 14, 14, (x, y) => (x === 5 || y === 3 || x === 14 || y === 14 ? 'k' : 'w'));
  SUIT_GRIDS[1].forEach((row, y) => row.split('').forEach((ch, x) => { if (ch !== '.') g[y + 6][x + 6] = ch; }));
  return pixelSvg(g.map((r) => r.join('')));
})();
