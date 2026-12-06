import type { Direction } from './world.ts';

/** Each physical input owns its direction. Releasing one must not cancel another. */
export function createDirectionInput() {
  const sources = new Map<string, Direction>();
  return {
    press(source: string, direction: Direction) {
      sources.set(source, direction);
    },
    release(source: string) {
      sources.delete(source);
    },
    directions(): Direction[] {
      return [...new Set(sources.values())];
    },
    clearKeys() {
      for (const source of sources.keys()) {
        if (source.startsWith('key:')) sources.delete(source);
      }
    },
    clear() {
      sources.clear();
    },
  };
}
