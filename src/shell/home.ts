import { h } from '../ui/dom';
import { storeFor } from './storage';
import type { GameDef } from './types';

export function renderHome(root: HTMLElement, games: GameDef[], open: (id: string) => void): () => void {
  const grid = h('div.desktop-grid');
  for (const g of games) {
    const btn = h('button.desk-icon', { type: 'button', 'aria-label': g.name });
    btn.innerHTML = g.icon;
    if (g.inProgress(storeFor(g.id))) btn.append(h('span.resume-dot'));
    btn.addEventListener('click', () => open(g.id));
    grid.append(btn);
  }
  const desktop = h('main.desktop', {}, grid);
  root.replaceChildren(desktop);
  return () => desktop.remove();
}
