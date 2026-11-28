// Generates the sliding block puzzle pack: src/games/blocks/puzzles.json
// Run: npm run gen:blocks   (Node 23.6+ runs TypeScript directly)
//
// Method: lay out random blocks, explore every position reachable from that
// layout, then measure each position's distance to a solved state with a
// breadth-first search that starts from all solved states at once. Any position at
// distance d is a puzzle whose par (minimum moves) is exactly d. The farthest
// position is the hardest puzzle those blocks can make.

import { writeFileSync } from 'node:fs';
import { EXIT_ROW, N, encode, isSolved, key, moves, type Block, type Pos } from '../src/games/blocks/logic.ts';

const PER_TIER = 250;
/** Par ranges per tier (inclusive). */
const TIERS: [number, number][] = [[4, 9], [10, 16], [17, 24], [25, 99]];
const MAX_STATES = 200_000;
const SEED = 20261128;

function mulberry32(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(SEED);
const randInt = (lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));

function randomLayout(): { blocks: Block[]; pos: Pos } {
  const used = new Uint8Array(N * N);
  const blocks: Block[] = [];
  const place = (b: Block) => {
    for (let k = 0; k < b.len; k++) {
      const i = (b.h ? b.r : b.r + k) * N + (b.h ? b.c + k : b.c);
      if (used[i]) return false;
    }
    for (let k = 0; k < b.len; k++) used[(b.h ? b.r : b.r + k) * N + (b.h ? b.c + k : b.c)] = 1;
    blocks.push(b);
    return true;
  };
  place({ r: EXIT_ROW, c: randInt(0, 3), len: 2, h: true });
  const want = randInt(9, 14);
  for (let tries = 0; blocks.length < want && tries < 200; tries++) {
    const len = rng() < 0.72 ? 2 : 3;
    const h = rng() < 0.5;
    if (h) {
      const r = randInt(0, N - 1);
      if (r === EXIT_ROW) continue; // a horizontal block on the exit row could never get out of the way
      place({ r, c: randInt(0, N - len), len, h });
    } else {
      place({ r: randInt(0, N - len), c: randInt(0, N - 1), len, h });
    }
  }
  return { blocks, pos: blocks.map((b) => (b.h ? b.c : b.r)) };
}

/** Relabels blocks by reading order (target stays 'A') so equal layouts compare equal. */
function canonical(s: string): string {
  const map = new Map<string, string>([['A', 'A']]);
  let next = 66;
  return s.split('').map((ch) => {
    if (ch === '.') return ch;
    if (!map.has(ch)) map.set(ch, String.fromCharCode(next++));
    return map.get(ch)!;
  }).join('');
}

function analyse(blocks: Block[], start: Pos) {
  const states: Pos[] = [start];
  const index = new Map<string, number>([[key(start), 0]]);
  const adj: number[][] = [];
  for (let s = 0; s < states.length; s++) {
    const pos = states[s];
    const out: number[] = [];
    for (const m of moves(blocks, pos)) {
      const p = pos.slice();
      p[m.block] = m.to;
      const k = key(p);
      let j = index.get(k);
      if (j === undefined) {
        j = states.length;
        index.set(k, j);
        states.push(p);
        if (states.length > MAX_STATES) return null;
      }
      out.push(j);
    }
    adj.push(out);
  }
  const dist = new Int32Array(states.length).fill(-1);
  let frontier: number[] = [];
  states.forEach((p, i) => { if (isSolved(blocks, p)) { dist[i] = 0; frontier.push(i); } });
  if (!frontier.length) return null;
  while (frontier.length) {
    const next: number[] = [];
    for (const i of frontier) for (const j of adj[i]) if (dist[j] < 0) { dist[j] = dist[i] + 1; next.push(j); }
    frontier = next;
  }
  return { states, dist };
}

const tiers: [string, number][][] = TIERS.map(() => []);
const seenPuzzles = new Set<string>();
const seenComponents = new Set<string>();
let samples = 0;
const t0 = Date.now();

/** Analyses a layout, files puzzles into tiers, and returns its hardest position. */
function consider(blocks: Block[], pos: Pos): { maxD: number; blocks: Block[] } | null {
  samples++;
  const res = analyse(blocks, pos);
  if (!res) return null;
  const { states, dist } = res;
  let maxD = 0;
  let maxI = 0;
  for (let i = 0; i < dist.length; i++) if (dist[i] > maxD) { maxD = dist[i]; maxI = i; }
  const hardest = blocks.map((b, i) => (b.h ? { ...b, c: states[maxI][i] } : { ...b, r: states[maxI][i] }));
  const sig = canonical(encode(blocks, states[maxI]));
  if (seenComponents.has(sig)) return { maxD, blocks: hardest };
  seenComponents.add(sig);

  TIERS.forEach(([lo, hi], t) => {
    if (tiers[t].length >= PER_TIER || maxD < lo) return;
    // Pick a target distance in this tier, then a random position at that distance.
    const d = maxD <= hi ? (t === TIERS.length - 1 ? maxD : randInt(lo, maxD)) : randInt(lo, hi);
    const at: number[] = [];
    for (let i = 0; i < dist.length; i++) if (dist[i] === d) at.push(i);
    const s = canonical(encode(blocks, states[at[Math.floor(rng() * at.length)]]));
    if (seenPuzzles.has(s)) return;
    seenPuzzles.add(s);
    tiers[t].push([s, d]);
  });

  if (samples % 500 === 0) {
    const secs = ((Date.now() - t0) / 1000).toFixed(0);
    console.log(`${samples} samples, ${secs}s, tiers: ${tiers.map((t) => t.length).join(' / ')}`);
  }
  return { maxD, blocks: hardest };
}

function cells(b: Block): number[] {
  return Array.from({ length: b.len }, (_, k) => (b.h ? b.r : b.r + k) * N + (b.h ? b.c + k : b.c));
}

/** Random local change: remove a block, add one, or both. */
function mutate(blocks: Block[]): Block[] {
  const out = blocks.map((b) => ({ ...b }));
  const op = rng();
  if ((op < 0.4 || op >= 0.7) && out.length > 4) out.splice(randInt(1, out.length - 1), 1);
  if (op >= 0.4) {
    const used = new Set(out.flatMap(cells));
    for (let tries = 0; tries < 50; tries++) {
      const len = rng() < 0.72 ? 2 : 3;
      const h = rng() < 0.5;
      const b: Block = h
        ? { r: randInt(0, N - 1), c: randInt(0, N - len), len, h }
        : { r: randInt(0, N - len), c: randInt(0, N - 1), len, h };
      if (h && b.r === EXIT_ROW) continue;
      if (cells(b).some((c) => used.has(c))) continue;
      out.push(b);
      break;
    }
  }
  return out;
}

const posOf = (blocks: Block[]) => blocks.map((b) => (b.h ? b.c : b.r));

while (tiers.some((t) => t.length < PER_TIER)) {
  const { blocks, pos } = randomLayout();
  let cur = consider(blocks, pos);
  // Hill-climb from promising layouts toward harder puzzles.
  if (!cur || cur.maxD < 12) continue;
  for (let step = 0; step < 150; step++) {
    const cand = mutate(cur.blocks);
    const res = consider(cand, posOf(cand));
    if (res && res.maxD >= cur.maxD) cur = res;
  }
}

for (const t of tiers) t.sort((a, b) => a[1] - b[1]);
const out = new URL('../src/games/blocks/puzzles.json', import.meta.url);
writeFileSync(out, JSON.stringify(tiers));
const hardest = Math.max(...tiers[3].map((p) => p[1]));
console.log(`done: ${samples} samples in ${((Date.now() - t0) / 1000).toFixed(0)}s, hardest par ${hardest}`);
