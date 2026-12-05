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
  it('옛 세 구획을 이전하고 구버전 탭의 원본을 남긴다. 빈 방문은 저장하지 않는다', () => {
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
    for (const key of [postcards, scenery, life]) expect(store.getItem(key)).not.toBeNull();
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
  it('이전 탭의 늦은 변경을 감지하고 명시적 선택 전에는 양쪽을 보존한다', () => {
    const store = memoryStore();
    store.setItem(postcards, '["home"]');
    const first = loadJourney(store).data!;
    updateJourney(store, { kind: 'edit', apply: () => ({ ...first, scenery: ['home:spring'] }) });
    store.setItem(postcards, '["home","garden"]');
    const raw = store.getItem(WORLD_SAVE);
    const pending = loadJourney(store);
    expect(pending.writable).toBe(false);
    expect(pending.legacyConflict?.incoming).toMatchObject({
      postcards: ['home', 'garden'],
      scenery: ['home:spring'],
    });
    expect(() => updateJourney(store, { kind: 'edit', apply: () => trip })).toThrow();
    expect(store.getItem(WORLD_SAVE)).toBe(raw);
    const action = {
      kind: 'resolve-legacy' as const,
      expected: pending.data!,
      token: pending.legacyConflict!.token,
      useLegacy: true,
    };
    store.setItem(postcards, '["home","garden","bridge"]');
    expect(() => updateJourney(store, action)).toThrow();
    const latest = loadJourney(store);
    const resolved = updateJourney(store, { ...action, token: latest.legacyConflict!.token });
    expect(resolved.writable).toBe(true);
    expect(resolved.data?.postcards).toEqual(['home', 'garden', 'bridge']);
    expect(resolved.data?.scenery).toEqual(['home:spring']);
    expect(resolved.undo).toEqual(pending.data);
    expect(store.getItem(postcards)).toBe('["home","garden","bridge"]');
  });

  it('여정 원문 중복 키와 UTF-8 크기 초과를 거절한다', () => {
    const raw = journeyText(trip);
    expect(parseJourney(raw.slice(0, -1) + ',"version":1}')).toBeNull();
    expect(parseJourney(raw.slice(0, -1) + ',"ver\\u0073ion":1}')).toBeNull();
    const nested =
      '{"format":"hobong-journey","version":1,"postcards":[],"scenery":[],' +
      '"life":{"garden":"seed","garden":"empty","decoration":"plain","fish":[],"greeted":false}}';
    expect(parseJourney(nested)).toBeNull();
    expect(parseJourney(raw + '　'.repeat(6000))).toBeNull();
    expect(parseJourney(raw)).toEqual(trip);
  });
});
