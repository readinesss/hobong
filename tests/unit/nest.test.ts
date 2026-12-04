import { describe, expect, it } from 'vitest';
import {
  changeNest,
  THEMES,
  newNest,
  nextIdle,
  PERSONALITIES,
  readNest,
} from '../../src/lib/character/nest.ts';

describe('둥지', () => {
  it('명시적인 부화만 도감을 채우고 중복 기념은 없다', () => {
    let state = newNest();
    for (const theme of [...THEMES, ...THEMES]) {
      state = changeNest(state, { kind: 'lay', theme });
      expect(changeNest(state, { kind: 'hatch' })).toEqual(state);
      expect(changeNest(state, { kind: 'lay', theme: 'star' })).toEqual(state);
      state = changeNest(state, { kind: 'warm' });
      state = changeNest(state, { kind: 'warm' });
      state = changeNest(state, { kind: 'hatch' });
      expect(state.egg).toBeNull();
    }
    expect(state.collection).toEqual([...THEMES]);
    expect(changeNest(state, { kind: 'hatch' })).toEqual(state);
    expect(changeNest(state, { kind: 'reset' })).toEqual(newNest());
  });

  it('알을 낳은 때의 성격을 고정하고 부화 변형만 수집한다', () => {
    let state = changeNest(newNest(), { kind: 'lay', theme: 'leaf', inherited: 'curious' });
    state = changeNest(state, { kind: 'personality', value: 'lively' });
    expect(state.egg?.inherited).toBe('curious');
    state = changeNest(state, { kind: 'warm' });
    state = changeNest(state, { kind: 'warm' });
    expect(readNest(JSON.parse(JSON.stringify(state)))).toEqual(state);
    const wrong = { ...state.egg!, inherited: 'lively' as const };
    expect(changeNest(state, { kind: 'hatch' }, wrong)).toBe(state);
    state = changeNest(state, { kind: 'hatch' }, state.egg);
    expect(state.collection).toEqual(['leaf']);
    expect(state.traits).toEqual(['leaf:curious']);
    state = changeNest(state, { kind: 'lay', theme: 'leaf', inherited: 'lively' });
    state = changeNest(changeNest(state, { kind: 'warm' }), { kind: 'warm' });
    state = changeNest(state, { kind: 'hatch' });
    expect(state.collection).toEqual(['leaf']);
    expect(state.traits).toEqual(['leaf:lively', 'leaf:curious']);
  });

  it('개체별 부화와 부모의 색·성격 계승을 보존한다', () => {
    const id = 'a'.repeat(32);
    let state = changeNest(newNest(), { kind: 'lay', theme: 'leaf', inherited: 'curious', id });
    state = changeNest(changeNest(state, { kind: 'warm' }), { kind: 'warm' });
    state = changeNest(state, { kind: 'hatch' });
    expect(state.lineage?.[0]).toMatchObject({
      id,
      generation: 1,
      parent: null,
      bodyTheme: 'leaf',
    });
    state = changeNest(state, {
      kind: 'lay',
      theme: 'star',
      inherited: 'calm',
      id: 'b'.repeat(32),
      parent: id,
    });
    expect(state.egg?.child).toMatchObject({
      generation: 2,
      parent: id,
      bodyTheme: 'leaf',
      inherited: 'curious',
    });
    state = changeNest(changeNest(state, { kind: 'warm' }), { kind: 'warm' });
    state = changeNest(state, { kind: 'hatch' });
    expect(state.lineage).toHaveLength(2);
    expect(readNest(JSON.parse(JSON.stringify(state)))).toEqual(state);
  });

  it('손상된 알과 중복 값을 정리한다', () => {
    expect(
      readNest({
        personality: 'bad',
        autonomous: 'true',
        egg: { theme: 'sun', stage: 3 },
        collection: ['star', 'star', 'bad', null],
      }),
    ).toEqual({ ...newNest(), collection: ['star'] });
    const state = changeNest(newNest(), { kind: 'lay', theme: 'leaf' });
    expect(readNest(JSON.parse(JSON.stringify(state)))).toEqual(state);
    expect(changeNest(state, { kind: 'cancel' })).toEqual(newNest());
  });

  it('다른 탭의 알에 옛 품기·부화 명령을 적용하지 않는다', () => {
    const old = changeNest(newNest(), { kind: 'lay', theme: 'sun' });
    let fresh = changeNest(newNest(), { kind: 'lay', theme: 'star' });
    fresh = changeNest(fresh, { kind: 'warm' });
    fresh = changeNest(fresh, { kind: 'warm' });
    expect(changeNest(fresh, { kind: 'hatch' }, old.egg)).toBe(fresh);
    expect(changeNest(fresh, { kind: 'cancel' }, old.egg)).toBe(fresh);
    expect(changeNest(fresh, { kind: 'hatch' }, fresh.egg).collection).toEqual(['star']);
  });

  it('추억 연동은 선택 사항이며 직접 성격을 고르면 해제된다', () => {
    const old = readNest({ personality: 'curious', autonomous: true });
    expect(old.followMemory).toBeUndefined();
    const linked = changeNest(old, { kind: 'followMemory', value: true });
    expect(readNest(JSON.parse(JSON.stringify(linked)))).toEqual(linked);
    const manual = changeNest(linked, { kind: 'personality', value: 'lively' });
    expect(manual.followMemory).toBe(false);
    expect(manual.personality).toBe('lively');
    expect(manual.autonomous).toBe(true);
  });

  it('성격별 몸짓과 연속 반복 방지', () => {
    for (const personality of PERSONALITIES) {
      for (const previous of ['sway', 'hop', 'peek'] as const) {
        for (let i = 0; i <= 100; i += 1) {
          expect(nextIdle(personality, previous, i / 100)).not.toBe(previous);
        }
      }
    }
    expect(nextIdle('calm', null, 0)).toBe('sway');
    expect(nextIdle('lively', null, 0)).toBe('hop');
    expect(nextIdle('curious', null, 0)).toBe('peek');
  });
});
