import { describe, expect, it } from 'vitest';
import placesRaw from '../../data/world/places.json';
import itemsRaw from '../../data/world/items.json';
import {
  ITEMS_FILE,
  PLACES_FILE,
  bannedTerm,
  checkWorldContent,
  isHaeyo,
  type ContentError,
} from '../../src/world/content/check.ts';
import { WORLD_ITEMS, WORLD_PLACES, itemName } from '../../src/world/content/index.ts';
import { PLACES, walkable } from '../../src/lib/game/world.ts';
import { DECORATIONS, FISH } from '../../src/lib/game/world-life.ts';
import { SCENERY_IDS, SCENERY_LINES } from '../../src/lib/game/world-scenery.ts';

/** 호봉월드 콘텐츠 데이터(W0-09): 실제 파일이 규칙을 지키고, 틀리면 파일과 ID 를 짚어 실패한다 */
const walk = (x: number, y: number) => walkable({ x, y });
const real = () => structuredClone({ places: placesRaw, items: itemsRaw });

function errorsAfter(mutate: (data: ReturnType<typeof real>) => void): ContentError[] {
  const data = real();
  mutate(data);
  return checkWorldContent(data, { walkable: walk });
}

describe('호봉월드 콘텐츠 데이터', () => {
  it('실제 data/world 파일은 오류가 없다', () => {
    expect(checkWorldContent({ places: placesRaw, items: itemsRaw }, { walkable: walk })).toEqual(
      [],
    );
  });

  it('장소 ID 는 저장 형식(엽서·풍경 키)과 같은 짧은 이름 7개 그대로다', () => {
    expect(PLACES.map((p) => p.id)).toEqual([
      'home',
      'garden',
      'bridge',
      'shore',
      'forest',
      'hill',
      'lake',
    ]);
    expect(SCENERY_IDS).toHaveLength(7 * 4);
    for (const place of WORLD_PLACES) expect(SCENERY_LINES[place.id]).toBe(place.scenery);
    expect(WORLD_PLACES.filter((p) => p.water).map((p) => p.id)).toEqual([
      'bridge',
      'shore',
      'lake',
    ]);
  });

  it('물고기·장식 데이터는 저장 형식의 값 목록과 하나씩 맞는다', () => {
    const keys = (kind: 'fish' | 'decor') =>
      WORLD_ITEMS.filter((i) => i.kind === kind).map((i) => i.key);
    expect(keys('fish')).toEqual([...FISH]);
    expect(keys('decor')).toEqual([...DECORATIONS]);
    expect(itemName('decor', 'lantern')).toBe('등불');
    expect(itemName('decor', 'none')).toBe('none');
    for (const fish of WORLD_ITEMS.filter((i) => i.kind === 'fish'))
      for (const place of fish.habitat)
        expect(PLACES.find((p) => p.id === place)?.water).toBe(true);
  });

  it('문구에 인사 정보 낱말이 없다', () => {
    const text = JSON.stringify([placesRaw, itemsRaw]);
    for (const word of ['호봉 ', '직급', '임용', '직렬', '봉급', '연가'])
      expect(text).not.toContain(word);
  });

  const cases: [string, (d: ReturnType<typeof real>) => void, string, string, RegExp][] = [
    [
      'ID 형식',
      (d) => void (d.places.places[1]!.id = 'Place.Garden'),
      PLACES_FILE,
      'Place.Garden',
      /종류\.이름/,
    ],
    [
      '파일별 종류',
      (d) => void (d.items.items[3]!.id = 'place.plain'),
      ITEMS_FILE,
      'place.plain',
      /fish·decor/,
    ],
    [
      '전역 유일',
      (d) => void (d.items.items[1]!.id = 'fish.silver'),
      ITEMS_FILE,
      'fish.silver',
      /겹쳐요/,
    ],
    [
      '참조 무결성',
      (d) => void (d.items.items[0]!.habitat = ['place.moon']),
      ITEMS_FILE,
      'fish.silver',
      /없는 장소/,
    ],
    [
      '이름 길이',
      (d) => void (d.places.places[0]!.name = '가'.repeat(41)),
      PLACES_FILE,
      'place.home',
      /40자/,
    ],
    [
      '설명 길이',
      (d) => void (d.items.items[4]!.desc = '나'.repeat(80) + '요.'),
      ITEMS_FILE,
      'decor.lantern',
      /80자/,
    ],
    [
      '해요체',
      (d) => void (d.places.places[2]!.line = '강을 건넌다.'),
      PLACES_FILE,
      'place.bridge',
      /해요체/,
    ],
    [
      '금지어',
      (d) => void (d.items.items[2]!.name = '젤다 물고기'),
      ITEMS_FILE,
      'fish.blue',
      /금지어 '젤다'/,
    ],
    [
      '알 수 없는 키',
      (d) => void Object.assign(d.items.items[5]!, { price: 3 }),
      ITEMS_FILE,
      'decor.flowers',
      /price/,
    ],
    [
      '걸을 수 없는 칸',
      (d) => void (d.places.places[6]!.x = 0),
      PLACES_FILE,
      'place.lake',
      /걸을 수 없는/,
    ],
    [
      '같은 칸',
      (d) => void Object.assign(d.places.places[1]!, { x: 1, y: 1 }),
      PLACES_FILE,
      'place.garden',
      /같은 칸/,
    ],
    ['태그', (d) => void (d.places.places[3]!.tags = ['lava']), PLACES_FILE, 'place.shore', /tags/],
  ];
  it.each(cases)('틀린 데이터(%s)는 그 파일과 ID 를 짚는다', (_name, mutate, file, id, message) => {
    const errors = errorsAfter(mutate);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors).toContainEqual(
      expect.objectContaining({ file, id, message: expect.stringMatching(message) }),
    );
  });

  it('파일 모양이 틀려도 던지지 않고 오류로 알린다', () => {
    expect(checkWorldContent({ places: null, items: [] })).toEqual([
      { file: PLACES_FILE, id: '-', message: '최상위가 객체가 아니에요.' },
      { file: ITEMS_FILE, id: '-', message: '최상위가 객체가 아니에요.' },
    ]);
    const errors = checkWorldContent({
      places: { version: 2, places: [7] },
      items: { version: 1, items: [] },
    });
    expect(errors.map((e) => e.message)).toEqual(
      expect.arrayContaining([expect.stringMatching(/version/), '항목이 객체가 아니에요.']),
    );
  });

  it('해요체와 금지어 판정', () => {
    expect(isHaeyo('쉬어 가요.')).toBe(true);
    expect(isHaeyo('여행이 시작되는 곳.')).toBe(false);
    expect(bannedTerm('Animal Crossing 같은 섬')).toBe('animalcrossing');
    expect(bannedTerm('G-T-A 도시')).toBe('gta');
    expect(bannedTerm('달빛 호수')).toBeNull();
  });
});
