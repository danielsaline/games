import type { Store } from './storage';

/** What the shell hands a game when it opens. */
export interface GameHost {
  /** Strip under the title bar for counters and the new-game button. */
  toolbar: HTMLElement;
  /** Main play area; fills the remaining space. */
  area: HTMLElement;
  /** Strip at the bottom, within thumb reach, for undo/hint buttons. */
  bottom: HTMLElement;
  /** Storage namespaced to this game. */
  store: Store;
}

export interface GameInstance {
  destroy(): void;
}

/** One stat: an optional small icon and a number (undefined shows dashes). */
export interface StatChip {
  icon?: string;
  value: number | undefined;
  digits?: number;
}

/** A line on the stats screen: an icon saying what is measured, then the values. */
export interface StatRow {
  icon: string;
  chips: StatChip[];
}

export interface GameDef {
  id: string;
  /** Screen-reader name; not shown on screen. */
  name: string;
  /** Pixel-art SVG for the desktop and title bar. */
  icon: string;
  /** True when there is a saved game worth resuming (shows a marker on the desktop). */
  inProgress(store: Store): boolean;
  mount(host: GameHost): GameInstance;
  /** Summary for the stats screen. */
  stats?(store: Store): StatRow[];
}
