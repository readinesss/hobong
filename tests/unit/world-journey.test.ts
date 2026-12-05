import { describe, expect, it } from 'vitest';
import { memoryStore } from '../../src/lib/store/storage.ts';
import { emptyWorldLife } from '../../src/lib/game/world-life.ts';
import {
  journeyText,
  loadJourney,
  parseJourney,
  updateJourney,
  WORLD_CORRUPT,
  WORLD_SAVE,
  type Journey,
} from '../../src/world/save/journey.ts';

const postcards = 'hobong.world-postcards.v1';
const scenery = 'hobong.world-scenery.v1';
const life = 'hobong.world-life.v1';
const trip: Journey = {
  postcards: ['home'],
  scenery: ['garden:spring'],
  life: { ...emptyWorldLife(), greeted: true },
};

describe('월드 여정 저장', () => {
  it('옛 세 구획을 먼저 저장하고 옛 키를 지운다. 새 기기의 빈 방문은 저장하지 않는다', () => {
    const store = memoryStore();
    loadJourney(store);
    expect(store.getItem(WORLD_SAVE)).toBeNull();
    for (const [key, value] of [
      [postcards, trip.postcards],
      [scenery, trip.scenery],
      [life, trip.life],
    ] as const)
      store.setItem(key, JSON.stringify(value));
    expect(() =>
      loadJourney({
        ...store,
        setItem() {
          throw new Error('quota');
        },
      }),
    ).toThrow();
    expect(store.getItem(postcards)).not.toBeNull();
    expect(loadJourney(store).data).toEqual(trip);
    for (const key of [postcards, scenery, life]) expect(store.getItem(key)).toBeNull();
    expect(loadJourney(store).data).toEqual(trip);
  });
  it('손상된 구획 원문을 보존한 뒤 다른 구획을 계속 사용한다', () => {
    const store = memoryStore();
    const original = JSON.stringify({ version: 1, ...trip, life: { extra: '개인 감시값' } });
    store.setItem(WORLD_SAVE, original);
    expect(() =>
      loadJourney({
        ...store,
        setItem() {
          throw new Error('quota');
        },
      }),
    ).toThrow();
    expect(store.getItem(WORLD_SAVE)).toBe(original);
    const state = loadJourney(store);
    expect(state.notice).toContain('원문');
    expect(JSON.parse(store.getItem(WORLD_CORRUPT)!)).toContain(original);
    expect(state.data).toEqual({ ...trip, life: emptyWorldLife() });
    expect(journeyText(state.data!)).not.toContain('개인 감시값');
  });
  it('미래 저장은 읽기 전용이며 파일의 미지원 키와 버전은 거절한다', () => {
    const store = memoryStore();
    const future = JSON.stringify({ version: 9, ...trip, bag: ['new'] });
    store.setItem(WORLD_SAVE, future);
    expect(loadJourney(store)).toMatchObject({ writable: false, data: trip });
    expect(() => updateJourney(store, { kind: 'edit', apply: () => trip })).toThrow();
    expect(store.getItem(WORLD_SAVE)).toBe(future);
    const file = JSON.parse(journeyText(trip));
    for (const extra of [
      { nickname: '개인 감시값' },
      { version: 2 },
      { life: { ...trip.life, nickname: '개인 감시값' } },
    ])
      expect(parseJourney(JSON.stringify({ ...file, ...extra }))).toBeNull();
    expect(parseJourney(journeyText(trip))).toEqual(trip);
  });
  it('다른 탭의 작업을 보존하고 오래된 적용·되돌리기를 거절한다', () => {
    const store = memoryStore();
    const initial = loadJourney(store).data!;
    const imported = updateJourney(store, { kind: 'import', expected: initial, incoming: trip });
    expect(loadJourney(store).undo).toEqual(initial);
    expect(updateJourney(store, { kind: 'undo', expected: trip, previous: initial }).data).toEqual(
      initial,
    );
    updateJourney(store, { kind: 'import', expected: initial, incoming: trip });
    const edited = updateJourney(store, {
      kind: 'edit',
      apply: (current) => ({ ...current, life: { ...current.life, garden: 'seed' } }),
    });
    expect(edited.data).toEqual({ ...trip, life: { ...trip.life, garden: 'seed' } });
    expect(edited.undo).toBeNull();
    expect(() =>
      updateJourney(store, { kind: 'undo', expected: trip, previous: imported.undo! }),
    ).toThrow();
    expect(() =>
      updateJourney(store, { kind: 'import', expected: trip, incoming: initial }),
    ).toThrow();
    expect(loadJourney(store).data).toEqual(edited.data);
  });
});
