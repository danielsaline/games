// Hands out puzzles instantly from a small stored buffer (one per level) and
// refills it in a background worker.
import type { Store } from '../../shell/storage';
import type { Grid, Level } from './logic';

export interface Generated {
  puzzle: Grid;
  solution: Grid;
}

export class PuzzleSupply {
  private worker: Worker | null = null;
  private nextId = 1;
  private pending = new Map<number, (g: Generated) => void>();

  constructor(private store: Store) {}

  private getWorker(): Worker {
    if (!this.worker) {
      this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (e: MessageEvent<{ id: number } & Generated>) => {
        const cb = this.pending.get(e.data.id);
        this.pending.delete(e.data.id);
        cb?.({ puzzle: e.data.puzzle, solution: e.data.solution });
      };
    }
    return this.worker;
  }

  private generate(level: Level): Promise<Generated> {
    return new Promise((resolve) => {
      const id = this.nextId++;
      this.pending.set(id, resolve);
      this.getWorker().postMessage({ id, level });
    });
  }

  private key(level: Level) {
    return `buffer.${level}`;
  }

  /** A puzzle for `level`: from the buffer if one is ready, otherwise freshly generated. */
  async take(level: Level): Promise<Generated> {
    const buffered = this.store.get<Generated>(this.key(level));
    if (buffered) {
      this.store.remove(this.key(level));
      void this.refill(level);
      return buffered;
    }
    const g = await this.generate(level);
    void this.refill(level);
    return g;
  }

  /** Makes sure every level has one puzzle waiting. */
  async fillAll(): Promise<void> {
    for (const level of [1, 2, 3, 4] as Level[]) await this.refill(level);
  }

  private async refill(level: Level): Promise<void> {
    if (this.store.get(this.key(level))) return;
    const g = await this.generate(level);
    if (!this.store.get(this.key(level))) this.store.set(this.key(level), g);
  }

  dispose() {
    this.worker?.terminate();
    this.worker = null;
    this.pending.clear();
  }
}
