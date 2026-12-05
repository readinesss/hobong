import { describe, expect, it } from 'vitest';
import { readPostcards } from '../../src/lib/game/world.ts';
import { readScenery } from '../../src/lib/game/world-scenery.ts';
import { readWorldLife } from '../../src/lib/game/world-life.ts';
import {
  copyWorldMigration,
  inspectWorldSave,
  LEGACY_KEYS,
  planWorldMigration,
  WORLD_SAVE_KEY,
} from '../../src/world/save/migration.mjs';

const parsers = { postcards: readPostcards, scenery: readScenery, life: readWorldLife };
const legacy = {
  [LEGACY_KEYS.postcards]: '["home","bridge"]',
  [LEGACY_KEYS.scenery]: '["home:spring"]',
  [LEGACY_KEYS.life]: '{"garden":"seed","decoration":"plain","fish":["silver"],"greeted":true}',
};

function memory(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
}

describe('W0-02 비파괴 복사 후보', () => {
  it('기존 3개 구획을 복사하고 원본과 재시도 결과를 보존한다', () => {
    const store = memory(legacy);
    expect(copyWorldMigration(store, parsers).status).toBe('copied');
    expect(inspectWorldSave(store.getItem(WORLD_SAVE_KEY), parsers)).toEqual({
      status: 'ready',
      data: {
        version: 1,
        postcards: readPostcards(legacy[LEGACY_KEYS.postcards]!),
        scenery: readScenery(legacy[LEGACY_KEYS.scenery]!),
        life: readWorldLife(legacy[LEGACY_KEYS.life]!),
      },
    });
    for (const [key, value] of Object.entries(legacy)) expect(store.getItem(key)).toBe(value);
    expect(copyWorldMigration(store, parsers).status).toBe('ready');
  });

  it('신규 사용자 저장소에 빈 기록을 만들지 않는다', () => {
    const store = memory();
    expect(copyWorldMigration(store, parsers).status).toBe('missing');
    expect(store.values.size).toBe(0);
  });

  it('일부 원본 손상과 미래 버전은 덮지 않는다', () => {
    const damaged = memory({ ...legacy, [LEGACY_KEYS.life]: '{' });
    expect(copyWorldMigration(damaged, parsers).status).toBe('legacy-invalid');
    expect(damaged.getItem(WORLD_SAVE_KEY)).toBeNull();
    const future = memory({ ...legacy, [WORLD_SAVE_KEY]: '{"version":2}' });
    expect(copyWorldMigration(future, parsers).status).toBe('future');
    expect(future.getItem(WORLD_SAVE_KEY)).toBe('{"version":2}');
  });

  it('쓰기 실패와 묵시적 실패에서 원본을 남긴다', () => {
    const store = memory(legacy);
    store.setItem = () => { throw new Error('quota'); };
    expect(copyWorldMigration(store, parsers).status).toBe('unavailable');
    store.setItem = () => {};
    expect(copyWorldMigration(store, parsers).status).toBe('conflict');
    expect(Object.fromEntries(store.values)).toEqual(legacy);
  });

  it('확인 가능한 경쟁 쓰기를 감지한다', () => {
    const store = memory(legacy);
    const get = store.getItem;
    let reads = 0;
    store.getItem = (key) => {
      if (key === WORLD_SAVE_KEY && ++reads === 2) store.values.set(key, '{"version":2}');
      return get(key);
    };
    expect(copyWorldMigration(store, parsers).status).toBe('conflict');
    expect(get(WORLD_SAVE_KEY)).toBe('{"version":2}');
  });

  it('개인정보 필드, 중복 키, 과대 입력을 거절한다', () => {
    const plan = planWorldMigration(memory(legacy), parsers);
    if (plan.status !== 'candidate' || !plan.raw) throw new Error('candidate');
    expect(inspectWorldSave(plan.raw.slice(0, -1) + ',"salary":999999}', parsers).status).toBe('invalid');
    expect(inspectWorldSave(plan.raw.slice(0, -1) + ',"version":1}', parsers).status).toBe('invalid');
    expect(inspectWorldSave(' '.repeat(8193), parsers).status).toBe('invalid');
  });
});
