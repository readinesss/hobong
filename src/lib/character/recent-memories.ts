import { isValidYmd } from '../calc/date.ts';
import type { Memory } from './life.ts';

/** One observed action per real recorded day; never infer actions from absent or future days. */
export function recentMemories(
  memories: readonly Memory[],
  days: readonly string[],
  today: string,
): Memory[] {
  if (!isValidYmd(today)) return [];
  const known = new Set(days.filter((day) => isValidYmd(day) && day <= today));
  const unique = new Map<string, Memory>();
  for (const memory of memories) {
    if (known.has(memory.day)) unique.set(memory.day, memory);
  }
  return [...unique.values()].sort((a, b) => a.day.localeCompare(b.day)).slice(-30);
}
