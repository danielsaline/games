import { h, iconButton } from '../ui/dom';
import { ICONS } from '../ui/icons';
import { storeFor } from './storage';
import type { GameDef } from './types';

/** Opens a game in a full-screen bevelled window. Returns a teardown function. */
export function renderWindow(root: HTMLElement, game: GameDef, close: () => void): () => void {
  const titleIcon = h('span.title-icon');
  titleIcon.innerHTML = game.icon;
  const closeBtn = iconButton(ICONS.close, 'Close', close, 'title-btn');

  const toolbar = h('div.toolbar');
  const area = h('div.area');
  const bottom = h('div.bottombar');

  const win = h(
    'section.window.raised',
    { 'aria-label': game.name },
    h('header.titlebar', {}, titleIcon, h('span.spacer'), closeBtn),
    toolbar,
    area,
    bottom,
  );
  root.replaceChildren(h('main.desktop.has-window', {}, win));

  const instance = game.mount({ toolbar, area, bottom, store: storeFor(game.id) });
  return () => {
    instance.destroy();
    win.remove();
  };
}
