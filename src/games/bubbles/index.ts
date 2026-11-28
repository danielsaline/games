import type { GameDef, GameHost, GameInstance } from '../../shell/types';
import type { Store } from '../../shell/storage';
import { capture, h, iconButton } from '../../ui/dom';
import { gridIcon, ICONS } from '../../ui/icons';
import { pixelSvg } from '../../ui/pixel';
import { counter } from '../../ui/segment';
import {
  center, clampAngle, colorsPresent, COLS, ceilingY, dealColor, DEAD_Y, emptyField, fillRows, get,
  isClear, isLost, LAUNCH_X, LAUNCH_Y, MAX_ROWS, place, PUZZLE_COUNT, puzzleField, pushRow,
  scoreFor, TOTAL_H, trace, widthOf, EMPTY,
  type Field, type Trace,
} from './logic';
import { BUBBLE_COLORS, makeSprites } from './sprites';
import './style.css';

type Mode = 'endless' | 'puzzle';

interface Saved {
  mode: Mode;
  puzzle: number;
  field: Field;
  colors: number;
  current: number;
  next: number;
  score: number;
  shots: number;
  misses: number;
  over: boolean;
  won: boolean;
}

interface Prefs { mode: Mode; puzzle: number }
interface Stats { best: number; puzzles: Record<number, number> }

const MISSES_PER_DROP = 5;
const SHOT_SPEED = 26; // bubble units per second
const ENDLESS_START_ROWS = 6;

const INFINITY = pixelSvg([
  '.kkk...kkk.',
  'k...k.k...k',
  'k....k....k',
  'k...k.k...k',
  '.kkk...kkk.',
]);

const icon = (() => {
  const g: string[][] = Array.from({ length: 15 }, () => Array(15).fill('.'));
  const dot = (cx: number, cy: number, col: string) => {
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) {
      const d = Math.abs(x) + Math.abs(y);
      if (d <= 3 && !(Math.abs(x) === 2 && Math.abs(y) === 2)) g[cy + y][cx + x] = d >= 3 || Math.abs(x) === 2 || Math.abs(y) === 2 ? 'k' : col;
    }
  };
  dot(2, 2, 'r'); dot(7, 2, 'b'); dot(12, 2, 'y'); dot(5, 6, 'l'); dot(10, 6, 'r');
  for (let y = 9; y <= 14; y++) g[y][7] = 'k';
  g[9][6] = 'k'; g[9][8] = 'k'; g[10][5] = 'k'; g[10][9] = 'k';
  return pixelSvg(g.map((r) => r.join('')));
})();

export const bubbles: GameDef = {
  id: 'bubbles',
  name: 'Bubble shooter',
  icon,
  inProgress(store: Store) {
    const s = store.get<Saved>('save');
    return !!s && !s.over && !s.won && s.shots > 0;
  },
  mount,
  stats(store) {
    const s: Stats = { best: 0, puzzles: {}, ...store.get<Stats>('stats') };
    return [
      { icon: ICONS.crown, chips: [{ value: s.best, digits: 6 }] },
      { icon: ICONS.check, chips: [{ value: Object.keys(s.puzzles).length, digits: 2 }] },
    ];
  },
};

function mount(host: GameHost): GameInstance {
  const { store } = host;
  const prefs: Prefs = { mode: 'endless', puzzle: 0, ...store.get<Prefs>('prefs') };
  const stats: Stats = { best: 0, puzzles: {}, ...store.get<Stats>('stats') };
  const rng = Math.random;

  let g: Saved = store.get<Saved>('save') ?? fresh(prefs.mode, prefs.puzzle);

  function fresh(mode: Mode, puzzle: number): Saved {
    let field: Field;
    let colors: number;
    if (mode === 'puzzle') ({ field, colors } = puzzleField(puzzle));
    else {
      field = emptyField();
      colors = 4;
      fillRows(field, ENDLESS_START_ROWS, colors, rng);
    }
    return {
      mode, puzzle, field, colors,
      current: dealColor(field, colors, rng), next: dealColor(field, colors, rng),
      score: 0, shots: 0, misses: 0, over: false, won: false,
    };
  }

  // ----- toolbar -----
  const scoreC = counter(6);
  const bestC = counter(6);
  const shotsC = counter(3);
  const fewestC = counter(3);
  const crown = h('span.bb-badge');
  crown.innerHTML = ICONS.crown;
  const star = h('span.bb-badge');
  star.innerHTML = ICONS.star;
  const face = iconButton(ICONS.smile, 'New game', () => restart(), 'face-btn');
  const left = h('div.bb-slot');
  const right = h('div.bb-slot');
  host.toolbar.append(left, face, right);

  // ----- canvas -----
  const canvas = h('canvas.bb-canvas');
  host.area.append(canvas);
  const ctx = canvas.getContext('2d')!;
  const overlay = h('div.overlay');
  overlay.hidden = true;
  host.area.append(overlay);

  // ----- bottom: mode   puzzle picker -----
  const modeBtn = iconButton(INFINITY, 'Mode', toggleMode, 'bb-mode');
  const numC = counter(2);
  const prevBtn = iconButton(ICONS.left, 'Previous puzzle', () => goPuzzle(g.puzzle - 1));
  const nextBtn = iconButton(ICONS.play, 'Next puzzle', () => goPuzzle(g.puzzle + 1));
  const picker = h('div.bb-group', {}, prevBtn, numC.el, nextBtn);
  host.bottom.classList.add('bb-bottom');
  host.bottom.append(modeBtn, picker);

  // ----- geometry -----
  let D = 40;
  let ox = 0;
  let oy = 0;
  let dpr = 1;
  let sprites: HTMLCanvasElement[] = [];

  function resize() {
    const W = host.area.clientWidth;
    const H = host.area.clientHeight;
    dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    D = Math.floor(Math.min(W / COLS, H / TOTAL_H));
    ox = Math.round((W - COLS * D) / 2);
    oy = Math.round((H - TOTAL_H * D) / 2);
    sprites = makeSprites(Math.round(D * dpr));
    draw();
  }

  // ----- game flow -----
  function save() {
    store.set('save', g);
  }

  function restart() {
    finishShotNow();
    effects = [];
    g = fresh(prefs.mode, prefs.puzzle);
    save();
    refreshChrome();
    draw();
  }

  function toggleMode() {
    prefs.mode = prefs.mode === 'endless' ? 'puzzle' : 'endless';
    store.set('prefs', prefs);
    refreshChrome();
    // Switches at once on an untouched game, otherwise from the next one.
    if (g.shots === 0 || g.over || g.won) restart();
  }

  function goPuzzle(n: number) {
    if (n < 0 || n >= PUZZLE_COUNT) return;
    prefs.puzzle = n;
    prefs.mode = 'puzzle';
    store.set('prefs', prefs);
    restart();
  }

  // ----- shot animation and effects -----
  interface Flight { trace: Trace; color: number; dist: number; total: number; started: number }
  interface Effect { kind: 'pop' | 'fall'; x: number; y: number; vy: number; color: number; started: number }
  let flight: Flight | null = null;
  let effects: Effect[] = [];
  let raf = 0;

  function fire(angle: number) {
    if (flight || g.over || g.won) return;
    const t = trace(g.field, angle);
    if (!t.cell) return;
    let total = 0;
    for (let i = 1; i < t.points.length; i++) {
      total += Math.hypot(t.points[i].x - t.points[i - 1].x, t.points[i].y - t.points[i - 1].y);
    }
    const f: Flight = { trace: t, color: g.current, dist: 0, total, started: performance.now() };
    flight = f;
    g.current = g.next;
    g.next = dealColor(g.field, g.colors, rng);
    loop();
    // Safety net: if animation frames are paused or throttled, land the shot anyway.
    window.setTimeout(() => {
      if (flight !== f) return;
      flight = null;
      land(f);
      draw();
    }, (total / SHOT_SPEED) * 1000 + 400);
  }

  function finishShotNow() {
    if (flight) land(flight);
    flight = null;
  }

  function land(f: Flight) {
    const cell = f.trace.cell!;
    g.shots++;
    const res = place(g.field, cell, f.color);
    const now = performance.now();
    for (const p of res.popped) {
      const c = center(g.field, p.cell[0], p.cell[1]);
      effects.push({ kind: 'pop', x: c.x, y: c.y, vy: 0, color: p.color, started: now });
    }
    for (const p of res.dropped) {
      const c = center(g.field, p.cell[0], p.cell[1]);
      effects.push({ kind: 'fall', x: c.x, y: c.y, vy: -2 - Math.random() * 2, color: p.color, started: now });
    }
    g.score += scoreFor(res);

    if (!res.popped.length) {
      g.misses++;
      if (g.misses >= MISSES_PER_DROP) {
        g.misses = 0;
        if (g.mode === 'endless') pushRow(g.field, g.colors, rng);
        else g.field.ceiling++;
      }
    }

    if (g.mode === 'endless') {
      g.colors = g.score >= 6000 ? 6 : g.score >= 2000 ? 5 : 4;
      if (isClear(g.field)) fillRows(g.field, 4, g.colors, rng); // cleared: here comes more
    } else if (isClear(g.field)) {
      g.won = true;
      const prev = stats.puzzles[g.puzzle];
      if (prev == null || g.shots < prev) stats.puzzles[g.puzzle] = g.shots;
      store.set('stats', stats);
    }

    // Keep the launcher to colours that are still on the board.
    const present = colorsPresent(g.field);
    if (present.length) {
      if (!present.includes(g.current)) g.current = dealColor(g.field, g.colors, rng);
      if (!present.includes(g.next)) g.next = dealColor(g.field, g.colors, rng);
    }

    if (!g.won && isLost(g.field)) g.over = true;
    if (g.mode === 'endless' && g.score > stats.best) {
      stats.best = g.score;
      store.set('stats', stats);
    }
    save();
    refreshChrome();
  }

  function loop() {
    cancelAnimationFrame(raf);
    let last = performance.now();
    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (flight) {
        flight.dist += SHOT_SPEED * dt;
        if (flight.dist >= flight.total) {
          const f = flight;
          flight = null;
          land(f);
        }
      }
      for (const e of effects) {
        if (e.kind === 'fall') { e.vy += 30 * dt; e.y += e.vy * dt; }
      }
      effects = effects.filter((e) => (e.kind === 'pop' ? now - e.started < 180 : e.y < TOTAL_H + 1));
      draw();
      if (flight || effects.length) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
  }

  // ----- drawing -----
  const px = (u: number) => Math.round(u * D * dpr);
  const sx = (u: number) => Math.round((ox + u * D) * dpr);
  const sy = (u: number) => Math.round((oy + u * D) * dpr);

  function bubble(color: number, x: number, y: number, scale = 1) {
    const s = sprites[color];
    if (!s) return;
    const size = px(scale);
    ctx.drawImage(s, sx(x) - size / 2, sy(y) - size / 2, size, size);
  }

  function pointAlong(t: Trace, dist: number) {
    let d = dist;
    for (let i = 1; i < t.points.length; i++) {
      const a = t.points[i - 1];
      const b = t.points[i];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (d <= len) return { x: a.x + ((b.x - a.x) * d) / len, y: a.y + ((b.y - a.y) * d) / len };
      d -= len;
    }
    return t.points[t.points.length - 1];
  }

  function draw() {
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#c0c0c0';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // playfield
    ctx.fillStyle = '#101828';
    ctx.fillRect(sx(0), sy(0), px(COLS), px(TOTAL_H));
    // ceiling (drops in puzzle mode)
    const cy = ceilingY(g.field);
    if (cy > 0) {
      ctx.fillStyle = '#808080';
      ctx.fillRect(sx(0), sy(0), px(COLS), px(cy));
      ctx.fillStyle = '#dfdfdf';
      ctx.fillRect(sx(0), sy(cy) - 2 * dpr, px(COLS), 2 * dpr);
    }
    // dead line
    ctx.fillStyle = '#ff0000';
    for (let x = 0; x < COLS; x += 0.25) ctx.fillRect(sx(x), sy(DEAD_Y), px(0.14), Math.max(1, dpr * 2));

    // field
    for (let r = 0; r < MAX_ROWS; r++) {
      for (let c = 0; c < widthOf(g.field, r); c++) {
        const v = get(g.field, r, c);
        if (v === EMPTY) continue;
        const p = center(g.field, r, c);
        bubble(v, p.x, p.y);
      }
    }

    // aim guide (up to the second wall bounce)
    if (aim != null && !flight && !g.over && !g.won) {
      const t = guideTrace();
      const bounceLimit = Math.min(t.points.length - 1, 3);
      ctx.fillStyle = '#ffffff';
      let dist = 0.7;
      let segEnd = 0;
      for (let i = 1; i <= bounceLimit; i++) {
        segEnd += Math.hypot(t.points[i].x - t.points[i - 1].x, t.points[i].y - t.points[i - 1].y);
      }
      while (dist < segEnd - 0.3) {
        const p = pointAlong(t, dist);
        const s = Math.max(2, Math.round(D * dpr * 0.08));
        ctx.fillRect(sx(p.x) - s / 2, sy(p.y) - s / 2, s, s);
        dist += 0.42;
      }
    }

    // launcher base
    ctx.fillStyle = '#808080';
    ctx.fillRect(sx(LAUNCH_X - 0.8), sy(LAUNCH_Y + 0.35), px(1.6), px(0.45));
    ctx.fillStyle = '#dfdfdf';
    ctx.fillRect(sx(LAUNCH_X - 0.8), sy(LAUNCH_Y + 0.35), px(1.6), Math.max(1, dpr * 2));
    // pointer
    const a = aim ?? Math.PI / 2;
    ctx.fillStyle = '#ffff00';
    for (let k = 0.6; k <= 1.1; k += 0.1) {
      const s = Math.max(2, Math.round(D * dpr * 0.1));
      ctx.fillRect(sx(LAUNCH_X + Math.cos(a) * k) - s / 2, sy(LAUNCH_Y - Math.sin(a) * k) - s / 2, s, s);
    }

    if (!g.over && !g.won) {
      bubble(g.current, LAUNCH_X, LAUNCH_Y);
      bubble(g.next, LAUNCH_X - 2, LAUNCH_Y + 0.1, 0.75);
    }

    // shots until the field drops
    const left = MISSES_PER_DROP - g.misses;
    for (let k = 0; k < MISSES_PER_DROP; k++) {
      const x = LAUNCH_X + 1.4 + k * 0.4;
      ctx.fillStyle = k < left ? '#ffff00' : '#404040';
      ctx.fillRect(sx(x), sy(LAUNCH_Y - 0.12), px(0.26), px(0.26));
    }

    if (flight) {
      const p = pointAlong(flight.trace, flight.dist);
      bubble(flight.color, p.x, p.y);
    }
    const now = performance.now();
    for (const e of effects) {
      if (e.kind === 'pop') bubble(e.color, e.x, e.y, Math.max(0, 1 - (now - e.started) / 180) * 1.2);
      else bubble(e.color, e.x, e.y);
    }
  }

  let guide: { angle: number; field: string; t: Trace } | null = null;
  function guideTrace(): Trace {
    const key = JSON.stringify(g.field.rows) + g.field.ceiling;
    if (!guide || guide.angle !== aim || guide.field !== key) guide = { angle: aim!, field: key, t: trace(g.field, aim!) };
    return guide.t;
  }

  // ----- chrome -----
  function refreshChrome() {
    const puzzle = g.mode === 'puzzle';
    if (puzzle) {
      left.replaceChildren(shotsC.el);
      right.replaceChildren(star, fewestC.el);
      shotsC.set(g.shots);
      fewestC.set(stats.puzzles[g.puzzle] ?? 0);
    } else {
      left.replaceChildren(scoreC.el);
      right.replaceChildren(crown, bestC.el);
      scoreC.set(g.score);
      bestC.set(stats.best);
    }
    modeBtn.innerHTML = prefs.mode === 'endless' ? INFINITY : gridIcon(3, 3, 2);
    picker.hidden = !puzzle;
    numC.set(g.puzzle + 1);
    prevBtn.disabled = g.puzzle === 0;
    nextBtn.disabled = g.puzzle >= PUZZLE_COUNT - 1;
    face.innerHTML = g.over ? ICONS.dead : g.won ? ICONS.cool : ICONS.smile;

    overlay.replaceChildren();
    overlay.hidden = !(g.over || g.won);
    if (g.over || g.won) {
      const big = h('div.overlay-face');
      big.innerHTML = g.over ? ICONS.dead : ICONS.cool;
      const buttons = h('div.overlay-buttons', {}, iconButton(ICONS.smile, 'Play again', restart));
      if (g.won && g.puzzle < PUZZLE_COUNT - 1) buttons.append(iconButton(ICONS.play, 'Next puzzle', () => goPuzzle(g.puzzle + 1)));
      overlay.append(big, buttons);
    }
  }

  // ----- input: drag to aim, release to fire; tap the next bubble to swap -----
  let aim: number | null = null;
  let press: { id: number; swap: boolean; x: number; y: number } | null = null;

  const toUnits = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left - ox) / D, y: (e.clientY - r.top - oy) / D };
  };
  const aimAt = (u: { x: number; y: number }) => {
    aim = clampAngle(Math.atan2(LAUNCH_Y - u.y, u.x - LAUNCH_X));
  };

  const onDown = (e: PointerEvent) => {
    if (press || flight || g.over || g.won) return;
    const u = toUnits(e);
    const swap = Math.hypot(u.x - (LAUNCH_X - 2), u.y - (LAUNCH_Y + 0.1)) < 0.7;
    press = { id: e.pointerId, swap, x: u.x, y: u.y };
    capture(canvas, e.pointerId);
    if (!swap) { aimAt(u); draw(); }
  };
  const onMove = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id || press.swap) return;
    aimAt(toUnits(e));
    draw();
  };
  const onUp = (e: PointerEvent) => {
    if (!press || e.pointerId !== press.id) return;
    const p = press;
    press = null;
    const u = toUnits(e);
    if (p.swap) {
      if (Math.hypot(u.x - p.x, u.y - p.y) < 0.5) {
        [g.current, g.next] = [g.next, g.current];
        save();
      }
      draw();
      return;
    }
    const angle = aim;
    aim = null;
    // Releasing below the launcher cancels the shot.
    if (angle != null && u.y < LAUNCH_Y - 0.3) fire(angle);
    else draw();
  };
  const onCancel = () => { press = null; aim = null; draw(); };
  const onVisibility = () => {
    if (document.visibilityState === 'hidden') { finishShotNow(); effects = []; save(); }
  };
  const ro = new ResizeObserver(resize);

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onCancel);
  document.addEventListener('visibilitychange', onVisibility);
  ro.observe(host.area);

  refreshChrome();
  resize();

  return {
    destroy() {
      finishShotNow();
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      save();
    },
  };
}

void BUBBLE_COLORS;
