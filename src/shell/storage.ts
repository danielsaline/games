// Namespaced JSON storage. Home-screen PWAs on iOS keep localStorage indefinitely.

const PREFIX = 'games.v1';

export interface Store {
  get<T>(key: string): T | null;
  set(key: string, value: unknown): void;
  remove(key: string): void;
}

export function storeFor(namespace: string): Store {
  const k = (key: string) => `${PREFIX}.${namespace}.${key}`;
  return {
    get<T>(key: string): T | null {
      try {
        const raw = localStorage.getItem(k(key));
        return raw == null ? null : (JSON.parse(raw) as T);
      } catch {
        return null;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(k(key), JSON.stringify(value));
      } catch {
        // Storage full or unavailable: the game keeps working, it just won't persist.
      }
    },
    remove(key) {
      localStorage.removeItem(k(key));
    },
  };
}
