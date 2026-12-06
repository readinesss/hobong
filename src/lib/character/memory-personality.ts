import type { CareAction, Memory } from './life.ts';
import type { NestState, Personality } from './nest.ts';
import { recentMemories } from './recent-memories.ts';

const STYLE: Record<CareAction, Personality> = {
  care: 'calm',
  rest: 'calm',
  learn: 'curious',
  play: 'lively',
};

/** 최근 30개의 기록일만 본다. 미접속 기간에는 기록 자체가 줄지 않는다. */
export function memoryPersonality(
  memories: readonly Memory[],
  context?: { days: readonly string[]; today: string },
): Personality | null {
  const recent = context
    ? recentMemories(memories, context.days, context.today)
    : memories.slice(-30);
  if (recent.length < 3) return null;
  const counts: Record<Personality, number> = { calm: 0, lively: 0, curious: 0 };
  for (const memory of recent) counts[STYLE[memory.action]] += 1;
  const ranked = (Object.keys(counts) as Personality[]).sort((a, b) => counts[b] - counts[a]);
  const first = ranked[0] as Personality;
  const second = ranked[1] as Personality;
  return counts[first] > counts[second] ? first : null;
}

export function effectivePersonality(
  nest: NestState | undefined,
  discovered: Personality | null,
): Personality {
  return (nest?.followMemory && discovered) || nest?.personality || 'calm';
}
