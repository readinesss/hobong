/**
 * 호봉월드 콘텐츠(장소·물건) — `data/world/*.json` 을 앱에서 쓰는 모양으로 바꿔 내보낸다(W0-09).
 *
 * 검증은 단위 테스트가 빌드 전에 한다(`check.ts`). 여기서는 다시 검사하지 않고 모양만 바꾼다.
 * 저장 형식의 ID 는 짧은 이름이다(`place.home` → `home`). 저장 형식을 바꾸지 않기 위해서다.
 */
import placesRaw from '../../../data/world/places.json';
import itemsRaw from '../../../data/world/items.json';
import { shortId, type ItemData, type PlaceData } from './check.ts';

export interface WorldPlace {
  /** 저장 형식의 짧은 ID(예: home) */
  id: string;
  x: number;
  y: number;
  name: string;
  mark: string;
  /** 도착했을 때 한 줄 */
  line: string;
  /** 풍경 기록을 남길 때 한 줄 */
  scenery: string;
  /** 물가(낚시를 할 수 있는 곳)인지 */
  water: boolean;
}

export interface WorldItem {
  /** 데이터 ID(예: fish.silver) */
  id: string;
  kind: 'fish' | 'decor';
  /** 저장 형식의 짧은 ID(예: silver) */
  key: string;
  name: string;
  desc: string;
  /** 물고기를 만날 수 있는 장소(짧은 ID) */
  habitat: string[];
}

export const WORLD_PLACES: readonly WorldPlace[] = (placesRaw.places as PlaceData[]).map((p) => ({
  id: shortId(p.id),
  x: p.x,
  y: p.y,
  name: p.name,
  mark: p.mark,
  line: p.line,
  scenery: p.scenery,
  water: p.tags.includes('water'),
}));

export const WORLD_ITEMS: readonly WorldItem[] = (itemsRaw.items as ItemData[]).map((item) => ({
  id: item.id,
  kind: item.id.startsWith('fish.') ? 'fish' : 'decor',
  key: shortId(item.id),
  name: item.name,
  desc: item.desc,
  habitat: (item.habitat ?? []).map(shortId),
}));

/** 종류와 짧은 ID 로 물건 이름을 찾는다. 없으면 짧은 ID 를 그대로 돌려준다 */
export function itemName(kind: WorldItem['kind'], key: string): string {
  return WORLD_ITEMS.find((item) => item.kind === kind && item.key === key)?.name ?? key;
}
