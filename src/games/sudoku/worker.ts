// Generates puzzles off the main thread so the board never stalls.
import { generate, type Level } from './logic';

self.onmessage = (e: MessageEvent<{ id: number; level: Level }>) => {
  const { id, level } = e.data;
  const { puzzle, solution } = generate(level);
  (self as unknown as Worker).postMessage({ id, level, puzzle, solution });
};
