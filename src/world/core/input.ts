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

/** Opposed physical climb inputs cancel; releasing either restores the other. */
export function createClimbInput() {
  const sources = new Map<string, number>();
  return {
    press(source: string, sign: number) {
      sources.set(source, Math.sign(sign));
    },
    release(source: string) {
      sources.delete(source);
    },
    value(): number {
      return Math.sign([...new Set(sources.values())].reduce((sum, sign) => sum + sign, 0));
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
