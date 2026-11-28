import { h, iconButton } from '../ui/dom';
import { ICONS } from '../ui/icons';
import { storeFor } from './storage';
import type { GameDef } from './types';

const LONG_PRESS_MS = 450;

export function renderHome(root: HTMLElement, games: GameDef[], open: (id: string) => void): () => void {
  const grid = h('div.desktop-grid');
  const tip = h('div.tooltip');
  tip.hidden = true;
  let tipTimer = 0;

  const showTip = (btn: HTMLElement, name: string) => {
    const r = btn.getBoundingClientRect();
    tip.textContent = name;
    tip.hidden = false;
    tip.style.left = `${Math.max(4, r.left)}px`;
    tip.style.top = `${r.bottom + 2}px`;
    clearTimeout(tipTimer);
    tipTimer = window.setTimeout(() => { tip.hidden = true; }, 1600);
  };

  for (const g of games) {
    const btn = h('button.desk-icon', { type: 'button', 'aria-label': g.name });
    btn.innerHTML = g.icon;
    if (g.inProgress(storeFor(g.id))) btn.append(h('span.resume-dot'));

    // Long-press shows the game's name; a normal tap opens it.
    let press = 0;
    let longPressed = false;
    btn.addEventListener('pointerdown', () => {
      longPressed = false;
      press = window.setTimeout(() => { longPressed = true; showTip(btn, g.name); }, LONG_PRESS_MS);
    });
    const cancel = () => clearTimeout(press);
    btn.addEventListener('pointerup', cancel);
    btn.addEventListener('pointerleave', cancel);
    btn.addEventListener('pointercancel', cancel);
    btn.addEventListener('click', () => {
      if (longPressed) { longPressed = false; return; }
      open(g.id);
    });
    grid.append(btn);
  }

  const tray = h('div.tray',
    {},
    iconButton(ICONS.chart, 'Stats', () => open('stats'), 'tray-btn'),
    iconButton(ICONS.gear, 'Settings', () => open('settings'), 'tray-btn'),
  );
  const desktop = h('main.desktop', {}, grid, tray, tip);
  root.replaceChildren(desktop);
  return () => {
    clearTimeout(tipTimer);
    desktop.remove();
  };
}
