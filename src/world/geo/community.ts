import type { Journey } from '../save/journey.ts';
import { regionOf, type RegionId } from './region.ts';
export const ACHIEVEMENTS = [
  { id: 'first-postcard', name: '첫 여행 엽서' },
  { id: 'all-postcards', name: '강변 탐험 완주' },
  { id: 'first-discovery', name: '첫 모험 수집품' },
  { id: 'garden-bloom', name: '꽃피운 정원' },
  { id: 'first-season', name: '계절의 기억' },
] as const;
export type AchievementId = (typeof ACHIEVEMENTS)[number]['id'];
export interface CommunitySubmission {
  format: 'hobong-community-v1';
  region: RegionId;
  achievements: AchievementId[];
}
export interface CommunityEntry {
  region: RegionId;
  achievement: AchievementId;
  count: number;
}
export function gameAchievements(journey: Journey | null): AchievementId[] {
  if (!journey) return [];
  const a: AchievementId[] = [];
  if (journey.postcards.length > 0) a.push('first-postcard');
  if (journey.postcards.length >= 7) a.push('all-postcards');
  if (journey.inventory?.owned.length) a.push('first-discovery');
  if (journey.life.garden === 'bloom') a.push('garden-bloom');
  if (journey.scenery.length) a.push('first-season');
  return a;
}
export function communitySubmission(
  region: RegionId,
  journey: Journey | null,
): CommunitySubmission {
  return { format: 'hobong-community-v1', region, achievements: gameAchievements(journey) };
}
export function readCommunity(value: unknown): CommunityEntry[] {
  if (!Array.isArray(value) || value.length > 85) return [];
  const result: CommunityEntry[] = [];
  const seen = new Set<string>();
  for (const row of value) {
    if (
      !row ||
      typeof row !== 'object' ||
      Object.keys(row).sort().join(',') !== 'achievement,count,region'
    )
      return [];
    if (
      !regionOf(row.region) ||
      !ACHIEVEMENTS.some((a) => a.id === row.achievement) ||
      !Number.isSafeInteger(row.count) ||
      row.count < 3 ||
      row.count > 10000000
    )
      return [];
    const key = row.region + ':' + row.achievement;
    if (seen.has(key)) return [];
    seen.add(key);
    result.push({ region: row.region, achievement: row.achievement, count: row.count });
  }
  return result;
}
