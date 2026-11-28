// The win celebration: cards leave the foundations one at a time and bounce
// across the screen, leaving trails (the canvas is never cleared).

import { paintCard } from './cards';

interface Geometry {
  cw: number;
  ch: number;
  topY: number;
  colX: (i: number) => number;
}

/** Starts the animation over `area`. Calls onDone when it ends or is tapped. Returns a cleanup. */
export function runCascade(area: HTMLElement, g: Geometry, onDone: () => void): () => void {
  const canvas = document.createElement('canvas');
  canvas.className = 'sol-cascade';
  const W = area.clientWidth;
  const H = area.clientHeight;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  area.append(canvas);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  ctx.imageSmoothingEnabled = false;

  // Kings first, cycling through the four foundations.
  const order: { card: number; x: number }[] = [];
  for (let rank = 12; rank >= 0; rank--) {
    for (let f = 0; f < 4; f++) order.push({ card: f * 13 + rank, x: g.colX(3 + f) });
  }

  let finished = false;
  let raf = 0;
  const finish = () => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(raf);
    onDone();
  };

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    queueMicrotask(finish);
  } else {
    const scale = g.cw / 50;
    const gravity = 0.55 * scale;
    let i = 0;
    let p = launch(order[0]);

    function launch(o: { card: number; x: number }) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      return {
        card: o.card,
        x: o.x,
        y: g.topY,
        vx: dir * (2 + Math.random() * 4) * scale,
        vy: -Math.random() * 6 * scale,
      };
    }

    const frame = () => {
      // Two physics steps per frame keeps the trail dense on fast phones.
      for (let step = 0; step < 2; step++) {
        p.vy += gravity;
        p.x += p.vx;
        p.y += p.vy;
        const floor = H - g.ch;
        if (p.y > floor) {
          p.y = floor;
          p.vy = -p.vy * 0.78;
        }
        paintCard(ctx, p.card, p.x, p.y, g.cw, g.ch);
        if (p.x < -g.cw || p.x > W) {
          i++;
          if (i >= order.length) { finish(); return; }
          p = launch(order[i]);
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }

  canvas.addEventListener('pointerdown', finish);
  return () => {
    finished = true;
    cancelAnimationFrame(raf);
    canvas.remove();
  };
}
