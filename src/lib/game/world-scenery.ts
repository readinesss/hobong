import { PLACES, type PlaceId } from './world.ts';
import { SEASONS, type Season } from './world-life.ts';

export const SCENERY_KEY = 'hobong.world-scenery.v1';
export type SceneryId = `${PlaceId}:${Season}`;
export const SCENERY_IDS: SceneryId[] = PLACES.flatMap((p) =>
  SEASONS.map((s): SceneryId => `${p.id}:${s}`),
);
/** 장소마다 풍경 기록 한 줄(`data/world/places.json` 의 scenery) */
export const SCENERY_LINES: Readonly<Record<PlaceId, string>> = Object.fromEntries(
  PLACES.map((p) => [p.id, p.scenery]),
);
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
