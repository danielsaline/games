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

export interface GameDef {
  id: string;
  /** Screen-reader name; not shown on screen. */
  name: string;
  /** Pixel-art SVG for the desktop and title bar. */
  icon: string;
  /** True when there is a saved game worth resuming (shows a marker on the desktop). */
  inProgress(store: Store): boolean;
  mount(host: GameHost): GameInstance;
}
