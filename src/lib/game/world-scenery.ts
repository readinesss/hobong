import { PLACES, type PlaceId } from './world.ts';
import { SEASONS, type Season } from './world-life.ts';

export const SCENERY_KEY = 'hobong.world-scenery.v1';
export type SceneryId = `${PlaceId}:${Season}`;
export const SCENERY_IDS: SceneryId[] = PLACES.flatMap((p) =>
  SEASONS.map((s): SceneryId => `${p.id}:${s}`),
);
export const SCENERY_LINES: Record<PlaceId, string> = {
  home: '따뜻한 둥지 앞에서 오늘의 바람을 기억했어요.',
  garden: '작은 꽃과 풀잎을 가만히 바라봤어요.',
  bridge: '흐르는 물결을 바라보며 쉬었어요.',
  shore: '강가에서 반짝이는 빛을 발견했어요.',
  forest: '숲 사이의 빛과 나뭇잎을 관찰했어요.',
  hill: '언덕에서 멀리 펼쳐진 풍경을 바라봤어요.',
  lake: '호수에 비친 계절을 함께 기억했어요.',
};
export function readScenery(raw: string | null): SceneryId[] | null {
  if (raw === null) return [];
  if (raw.length > 2048) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!Array.isArray(value) || !value.every((v) => SCENERY_IDS.includes(v))) return null;
    return SCENERY_IDS.filter((id) => value.includes(id));
  } catch {
    return null;
  }
}
export function loadScenery(): SceneryId[] | null {
  try {
    return readScenery(localStorage.getItem(SCENERY_KEY));
  } catch {
    return null;
  }
}
export function saveScenery(place: PlaceId, season: Season): SceneryId[] | null {
  const id: SceneryId = `${place}:${season}`;
  try {
    const before = loadScenery();
    if (!before || !SCENERY_IDS.includes(id)) return null;
    if (before.includes(id)) return before;
    const next = SCENERY_IDS.filter((v) => v === id || before.includes(v));
    localStorage.setItem(SCENERY_KEY, JSON.stringify(next));
    return next;
  } catch {
    return null;
  }
}
