// Built-in windows opened from the desktop tray: stats and settings.

import { GAMES } from '../games/registry';
import { h, iconButton } from '../ui/dom';
import { ICONS } from '../ui/icons';
import { counter } from '../ui/segment';
import { storeFor } from './storage';
import type { GameDef } from './types';

// ----- desktop colour -----

export const DESK_COLORS = ['#008080', '#008000', '#000080', '#800080', '#800000', '#808080'];
const shellStore = storeFor('shell');

export function applyDeskColor(color = shellStore.get<{ desk?: string }>('prefs')?.desk ?? DESK_COLORS[0]) {
  document.documentElement.style.setProperty('--desk', color);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
}

// ----- stats -----

export const statsApp: GameDef = {
  id: 'stats',
  name: 'Stats',
  icon: ICONS.chart,
  inProgress: () => false,
  mount(host) {
    const list = h('div.sys-list');
    for (const g of GAMES) {
      if (!g.stats) continue;
      const head = h('div.sys-game-icon');
      head.innerHTML = g.icon;
      const rows = g.stats(storeFor(g.id)).map((row) => {
        const lead = h('span.sys-lead');
        lead.innerHTML = row.icon;
        const chips = row.chips.map((chip) => {
          const c = counter(chip.digits ?? 3);
          if (chip.value == null) c.blank();
          else c.set(chip.value);
          const el = h('span.sys-chip');
          if (chip.icon) {
            const ic = h('span.sys-chip-icon');
            ic.innerHTML = chip.icon;
            el.append(ic);
          }
          el.append(c.el);
          return el;
        });
        return h('div.sys-row', {}, lead, ...chips);
      });
      list.append(h('section.sys-panel.raised', { 'aria-label': g.name }, head, h('div.sys-rows', {}, ...rows)));
    }
    host.area.append(list);
    host.area.classList.add('sys-area');
    return { destroy() { host.area.classList.remove('sys-area'); } };
  },
};

// ----- settings -----

export const settingsApp: GameDef = {
  id: 'settings',
  name: 'Settings',
  icon: ICONS.gear,
  inProgress: () => false,
  mount(host) {
    const prefs = shellStore.get<{ desk?: string }>('prefs') ?? {};
    const current = prefs.desk ?? DESK_COLORS[0];

    // Desktop colour swatches
    const swatches = DESK_COLORS.map((color) => {
      const b = h('button.btn.sys-swatch', { type: 'button', 'aria-label': `Desktop colour ${color}` });
      b.style.setProperty('--swatch', color);
      if (color === current) b.classList.add('on');
      b.addEventListener('click', () => {
        shellStore.set('prefs', { ...prefs, desk: color });
        applyDeskColor(color);
        swatches.forEach((s) => s.classList.toggle('on', s === b));
      });
      return b;
    });
    const deskIcon = h('span.sys-lead');
    deskIcon.innerHTML = ICONS.smile;

    // Reset all stats: tap once to arm (warning icon), tap again within 3 s to confirm.
    let armed = 0;
    const reset = iconButton(ICONS.trash, 'Reset all stats', () => {
      if (!armed) {
        reset.innerHTML = ICONS.warn;
        reset.classList.add('armed');
        armed = window.setTimeout(disarm, 3000);
        return;
      }
      clearTimeout(armed);
      armed = 0;
      for (const g of GAMES) {
        const s = storeFor(g.id);
        s.remove('stats');
        s.remove('progress');
      }
      reset.classList.remove('armed');
      reset.innerHTML = ICONS.check;
      reset.disabled = true;
      window.setTimeout(() => { reset.innerHTML = ICONS.trash; reset.disabled = false; }, 1500);
    });
    function disarm() {
      armed = 0;
      reset.innerHTML = ICONS.trash;
      reset.classList.remove('armed');
    }
    const statsIcon = h('span.sys-lead');
    statsIcon.innerHTML = ICONS.chart;

    host.area.append(h('div.sys-list', {},
      h('section.sys-panel.raised', {}, h('div.sys-row', {}, deskIcon, h('div.sys-swatches', {}, ...swatches))),
      h('section.sys-panel.raised', {}, h('div.sys-row', {}, statsIcon, reset)),
    ));
    host.area.classList.add('sys-area');
    return {
      destroy() {
        clearTimeout(armed);
        host.area.classList.remove('sys-area');
      },
    };
  },
};

export const SYSTEM_APPS = [statsApp, settingsApp];
