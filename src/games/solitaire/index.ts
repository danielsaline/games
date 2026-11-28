import type { GameDef, GameHost, GameInstance } from '../../shell/types';
import type { Store } from '../../shell/storage';
import { capture, h, iconButton } from '../../ui/dom';
import { ICONS } from '../../ui/icons';
import { counter } from '../../ui/segment';
import { cardFace, FAST_FORWARD, miniCards, RECYCLE, SOLITAIRE_ICON, SUIT_GHOSTS } from './cards';
import {
  autoStep, bestTarget, canAutoComplete, deal, draw, isWon, move, picked,
  type From, type State, type To,
} from './logic';
import { runCascade } from './cascade';
import './style.css';

interface HistoryEntry {
  s: State;
  /** Set when the entry is a whole previous game (undoing a new deal restores its clock). */
  t?: number;
}

interface Saved {
  state: State;
  history: HistoryEntry[];
  elapsedMs: number;
  won: boolean;
}

interface Stats {
  played: number;
  won: number;
  bestTime?: number;
  fewestMoves?: number;
}

interface Prefs {
  drawCount: 1 | 3;
}

const HISTORY_CAP = 300;
const DRAG_THRESHOLD = 6;

export const solitaire: GameDef = {
  id: 'solitaire',
  name: 'Solitaire',
  icon: SOLITAIRE_ICON,
  inProgress(store: Store) {
    const s = store.get<Saved>('save');
    return !!s && !s.won && s.state.moves > 0;
  },
  mount,
  stats(store) {
    const s: Stats = { played: 0, won: 0, ...store.get<Stats>('stats') };
    return [
      { icon: ICONS.play, chips: [{ value: s.played, digits: 4 }] },
      { icon: ICONS.cool, chips: [{ value: s.won, digits: 4 }] },
      { icon: ICONS.clock, chips: [{ value: s.bestTime }] },
      { icon: ICONS.star, chips: [{ value: s.fewestMoves }] },
    ];
  },
};

function mount(host: GameHost): GameInstance {
  const { store } = host;
  const prefs: Prefs = { drawCount: 1, ...store.get<Prefs>('prefs') };
  const stats: Stats = { played: 0, won: 0, ...store.get<Stats>('stats') };
  const saved = store.get<Saved>('save');

  let state: State = saved?.state ?? deal(prefs.drawCount);
  let history: HistoryEntry[] = saved?.history ?? [];
  let won = saved?.won ?? false;
  let elapsedMs = saved?.elapsedMs ?? 0;
  let runningSince: number | null = null;
  let autoTimer: number | null = null;
  let stopCascade: (() => void) | null = null;
  let cascadeRunning = false;

  // ----- toolbar: moves · face (new deal) · time -----
  const movesC = counter(3);
  const timeC = counter(3);
  const face = iconButton(ICONS.smile, 'New game', () => newGame(), 'face-btn');
  host.toolbar.append(movesC.el, face, timeC.el);

  // ----- table -----
  const table = h('div.sol-table');
  host.area.append(table);
  const overlay = h('div.overlay');
  overlay.hidden = true;
  host.area.append(overlay);

  const stockSlot = h('div.sol-slot.sol-stock');
  stockSlot.innerHTML = `<div class="sol-recycle">${RECYCLE}</div>`;
  const foundSlots = [0, 1, 2, 3].map((f) => {
    const el = h('div.sol-slot');
    el.innerHTML = `<div class="sol-ghost">${SUIT_GHOSTS[f]}</div>`;
    return el;
  });
  const tabSlots = Array.from({ length: 7 }, () => h('div.sol-slot'));
  table.append(stockSlot, ...foundSlots, ...tabSlots);

  const cardEls: HTMLElement[] = Array.from({ length: 52 }, (_, c) => cardFace(c));
  table.append(...cardEls);

  // ----- bottom: draw mode · undo · auto-complete -----
  const drawBtn = iconButton(miniCards(prefs.drawCount), 'Draw mode', toggleDraw);
  const undoBtn = iconButton(ICONS.undo, 'Undo', undo);
  const autoBtn = iconButton(FAST_FORWARD, 'Finish', autoComplete);
  host.bottom.classList.add('sol-bottom');
  host.bottom.append(drawBtn, h('div.sol-group', {}, undoBtn, autoBtn));

  // ----- timer -----
  const elapsed = () => elapsedMs + (runningSince == null ? 0 : performance.now() - runningSince);
  function syncTimer() {
    const run = state.moves > 0 && !won && document.visibilityState === 'visible';
    if (run && runningSince == null) runningSince = performance.now();
    if (!run && runningSince != null) { elapsedMs = elapsed(); runningSince = null; }
  }
  const tick = window.setInterval(() => timeC.set(Math.floor(elapsed() / 1000)), 250);

  function save() {
    if (runningSince != null) { elapsedMs = elapsed(); runningSince = performance.now(); }
    store.set('save', { state, history: history.slice(-HISTORY_CAP), elapsedMs, won } satisfies Saved);
  }

  // ----- game flow -----
  function commit(next: State) {
    if (state.moves === 0 && next.moves === 1) {
      stats.played++;
      store.set('stats', stats);
    }
    history.push({ s: state });
    state = next;
    if (isWon(state)) celebrate();
    syncTimer();
    save();
    render();
  }

  function newGame() {
    stopAuto();
    clearCascade();
    history.push({ s: state, t: elapsed() });
    state = deal(prefs.drawCount);
    won = false;
    elapsedMs = 0;
    runningSince = null;
    save();
    render(true);
  }

  function undo() {
    stopAuto();
    const entry = history.pop();
    if (!entry) return;
    state = entry.s;
    if (entry.t != null) {
      elapsedMs = entry.t;
      runningSince = null;
    }
    won = isWon(state);
    clearCascade();
    syncTimer();
    save();
    render();
  }

  function toggleDraw() {
    prefs.drawCount = prefs.drawCount === 1 ? 3 : 1;
    store.set('prefs', prefs);
    drawBtn.innerHTML = miniCards(prefs.drawCount);
    // Applies right away on an untouched deal, otherwise from the next deal.
    if (state.moves === 0) {
      state = { ...state, drawCount: prefs.drawCount };
      save();
      render();
    }
  }

  function autoComplete() {
    if (!canAutoComplete(state) || autoTimer != null) return;
    const step = () => {
      const next = autoStep(state);
      if (!next) { stopAuto(); return; }
      commit(next);
      if (isWon(state)) stopAuto();
    };
    autoTimer = window.setInterval(step, 90);
    step();
  }
  function stopAuto() {
    if (autoTimer != null) clearInterval(autoTimer);
    autoTimer = null;
  }

  function celebrate() {
    won = true;
    syncTimer();
    const secs = Math.floor(elapsed() / 1000);
    stats.won++;
    if (stats.bestTime == null || secs < stats.bestTime) stats.bestTime = secs;
    if (stats.fewestMoves == null || state.moves < stats.fewestMoves) stats.fewestMoves = state.moves;
    store.set('stats', stats);
    const L = layout();
    cascadeRunning = true;
    stopCascade = runCascade(host.area, L, () => {
      cascadeRunning = false;
      renderOverlay();
    });
  }

  function clearCascade() {
    stopCascade?.();
    stopCascade = null;
    cascadeRunning = false;
  }

  // ----- layout -----
  interface Layout {
    cw: number; ch: number; pad: number; gap: number; topY: number; tabY: number;
    colX: (i: number) => number; downOff: number[]; upOff: number[];
  }

  function layout(): Layout {
    const W = host.area.clientWidth;
    const H = host.area.clientHeight;
    const pad = 6;
    const gap = 4;
    const cw = Math.floor(Math.min((W - 2 * pad - 6 * gap) / 7, (H - 2 * pad) / 4.6));
    const ch = Math.round(cw * 1.4);
    const total = 7 * cw + 6 * gap;
    const left = Math.round((W - total) / 2);
    const colX = (i: number) => left + i * (cw + gap);
    const topY = pad;
    const tabY = topY + ch + Math.round(ch * 0.18);
    const avail = H - pad - tabY - ch;
    const baseDown = Math.round(ch * 0.12);
    const baseUp = Math.round(ch * 0.3);
    const downOff: number[] = [];
    const upOff: number[] = [];
    state.tableau.forEach((col) => {
      const need = col.down.length * baseDown + Math.max(0, col.up.length - 1) * baseUp;
      const k = need > avail ? avail / need : 1;
      downOff.push(baseDown * k);
      upOff.push(baseUp * k);
    });
    table.style.setProperty('--cw', `${cw}px`);
    table.style.setProperty('--ch', `${ch}px`);
    return { cw, ch, pad, gap, topY, tabY, colX, downOff, upOff };
  }

  function setPos(el: HTMLElement, x: number, y: number, z: number) {
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    el.style.zIndex = String(z);
  }

  function render(instant = false) {
    const L = layout();
    table.classList.toggle('instant', instant);
    setPos(stockSlot, L.colX(0), L.topY, 0);
    stockSlot.classList.toggle('empty', !state.stock.length);
    foundSlots.forEach((el, f) => setPos(el, L.colX(3 + f), L.topY, 0));
    tabSlots.forEach((el, i) => setPos(el, L.colX(i), L.tabY, 0));

    const place = (c: number, x: number, y: number, z: number, up: boolean) => {
      const el = cardEls[c];
      el.classList.toggle('down', !up);
      setPos(el, x, y, z);
    };

    state.stock.forEach((c, i) => place(c, L.colX(0), L.topY, 10 + i, false));
    const fanFrom = state.drawCount === 3 ? Math.max(0, state.waste.length - 3) : state.waste.length;
    state.waste.forEach((c, i) => {
      const k = i >= fanFrom ? i - fanFrom : 0;
      place(c, L.colX(1) + k * Math.round(L.cw * 0.34), L.topY, 100 + i, true);
    });
    state.foundations.forEach((pile, f) => pile.forEach((c, i) => place(c, L.colX(3 + f), L.topY, 200 + i, true)));
    state.tableau.forEach((col, ci) => {
      let y = L.tabY;
      let z = 300;
      col.down.forEach((c) => { place(c, L.colX(ci), y, z++, false); y += L.downOff[ci]; });
      col.up.forEach((c) => { place(c, L.colX(ci), y, z++, true); y += L.upOff[ci]; });
    });

    if (instant) requestAnimationFrame(() => table.classList.remove('instant'));

    movesC.set(state.moves);
    timeC.set(Math.floor(elapsed() / 1000));
    undoBtn.disabled = !history.length;
    autoBtn.disabled = !canAutoComplete(state);
    face.innerHTML = won ? ICONS.cool : ICONS.smile;
    if (!won || cascadeRunning) overlay.hidden = true;
    else renderOverlay();
  }

  function renderOverlay() {
    overlay.replaceChildren();
    overlay.hidden = !won;
    if (!won) return;
    const big = h('div.overlay-face');
    big.innerHTML = ICONS.cool;
    overlay.append(big, h('div.overlay-buttons', {}, iconButton(ICONS.smile, 'New game', newGame)));
  }

  // ----- where is a card? -----
  type Where = From | { pile: 'stock' } | { pile: 'hidden' };
  function locate(card: number): Where {
    if (state.stock.includes(card)) return { pile: 'stock' };
    const wi = state.waste.indexOf(card);
    if (wi >= 0) return wi === state.waste.length - 1 ? { pile: 'waste' } : { pile: 'hidden' };
    for (let f = 0; f < 4; f++) {
      const pile = state.foundations[f];
      if (pile.includes(card)) return pile[pile.length - 1] === card ? { pile: 'found', f } : { pile: 'hidden' };
    }
    for (let col = 0; col < 7; col++) {
      const index = state.tableau[col].up.indexOf(card);
      if (index >= 0) return { pile: 'tab', col, index };
    }
    return { pile: 'hidden' };
  }

  // ----- input -----
  let drag: {
    id: number; from: From | { pile: 'stock' }; cards: number[]; x0: number; y0: number;
    starts: { x: number; y: number }[]; moved: boolean;
  } | null = null;

  const readXY = (el: HTMLElement) => {
    const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(el.style.transform);
    return { x: m ? Number(m[1]) : 0, y: m ? Number(m[2]) : 0 };
  };

  const onDown = (e: PointerEvent) => {
    if (drag || won || autoTimer != null) return;
    const target = e.target as Element;
    if (target.closest('.sol-stock')) {
      drag = { id: e.pointerId, from: { pile: 'stock' }, cards: [], x0: e.clientX, y0: e.clientY, starts: [], moved: false };
      return;
    }
    const el = target.closest<HTMLElement>('.card');
    if (!el) return;
    const where = locate(Number(el.dataset.card));
    if (where.pile === 'hidden') return;
    if (where.pile === 'stock') {
      drag = { id: e.pointerId, from: where, cards: [], x0: e.clientX, y0: e.clientY, starts: [], moved: false };
      return;
    }
    const cards = picked(state, where);
    drag = {
      id: e.pointerId, from: where, cards, x0: e.clientX, y0: e.clientY,
      starts: cards.map((c) => readXY(cardEls[c])), moved: false,
    };
    capture(table, e.pointerId);
  };

  const onMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id || !drag.cards.length) return;
    const dx = e.clientX - drag.x0;
    const dy = e.clientY - drag.y0;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
    drag.moved = true;
    drag.cards.forEach((c, i) => {
      const el = cardEls[c];
      el.classList.add('dragging');
      setPos(el, drag!.starts[i].x + dx, drag!.starts[i].y + dy, 1000 + i);
    });
  };

  const onUp = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    d.cards.forEach((c) => cardEls[c].classList.remove('dragging'));

    if (d.from.pile === 'stock') {
      const next = draw(state);
      if (next) commit(next);
      return;
    }
    const from = d.from;
    let next: State | null = null;
    if (!d.moved) {
      const to = bestTarget(state, from);
      if (to) next = move(state, from, to);
    } else {
      const to = dropTarget(d.starts[0].x + (e.clientX - d.x0), d.starts[0].y + (e.clientY - d.y0));
      if (to) next = move(state, from, to);
    }
    if (next) commit(next);
    else render();
  };

  /** Which pile a dragged card (top-left at x, y) was dropped on. */
  function dropTarget(x: number, y: number): To | null {
    const L = layout();
    const cx = x + L.cw / 2;
    const cy = y + L.ch / 2;
    const col = Math.max(0, Math.min(6, Math.round((cx - L.colX(0) - L.cw / 2) / (L.cw + L.gap))));
    if (cy < L.tabY) return col >= 3 ? { pile: 'found' } : null;
    return { pile: 'tab', col };
  }

  const onCancel = () => {
    if (!drag) return;
    drag.cards.forEach((c) => cardEls[c].classList.remove('dragging'));
    drag = null;
    render();
  };
  const onVisibility = () => { syncTimer(); save(); };
  const ro = new ResizeObserver(() => render(true));

  table.addEventListener('pointerdown', onDown);
  table.addEventListener('pointermove', onMove);
  table.addEventListener('pointerup', onUp);
  table.addEventListener('pointercancel', onCancel);
  document.addEventListener('visibilitychange', onVisibility);
  ro.observe(host.area);

  syncTimer();
  render(true);

  return {
    destroy() {
      stopAuto();
      clearCascade();
      clearInterval(tick);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      if (runningSince != null) { elapsedMs = elapsed(); runningSince = null; }
      store.set('save', { state, history: history.slice(-HISTORY_CAP), elapsedMs, won } satisfies Saved);
    },
  };
}
