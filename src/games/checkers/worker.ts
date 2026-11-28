// Runs the computer's search off the main thread.
import { chooseMove, type Level } from './ai';
import type { State } from './logic';

self.onmessage = (e: MessageEvent<{ id: number; state: State; level: Level }>) => {
  const { id, state, level } = e.data;
  (self as unknown as Worker).postMessage({ id, move: chooseMove(state, level) });
};
