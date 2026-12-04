import { nextRandom } from './catch.ts';

export function shuffle<T>(values: readonly T[], seed: number): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const draw = nextRandom(seed);
    seed = draw.seed;
    const j = Math.floor(draw.value * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}
export const PAIRS = ['책', '별', '꽃', '도장', '커피', '편지'] as const;
export function memoryDeck(seed: number) {
  return shuffle([...PAIRS, ...PAIRS], seed);
}
export function memoryPoints(moves: number) {
  return Math.max(0, 1200 - 100 * Math.max(0, moves - 6));
}
export const SORT_TASKS = [
  { label: '공문', box: '서류' },
  { label: '결재 문서', box: '서류' },
  { label: '회의록', box: '서류' },
  { label: '책', box: '취미' },
  { label: '카메라', box: '취미' },
  { label: '퍼즐', box: '취미' },
  { label: '베개', box: '휴식' },
  { label: '찻잔', box: '휴식' },
  { label: '담요', box: '휴식' },
] as const;
