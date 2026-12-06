import { describe, expect, it } from 'vitest';
import {
  memoryPersonality,
  effectivePersonality,
} from '../../src/lib/character/memory-personality.ts';
import { newNest } from '../../src/lib/character/nest.ts';
import type { CareAction, Memory } from '../../src/lib/character/life.ts';

const memories = (actions: CareAction[]): Memory[] =>
  actions.map((action, index) => ({ day: String(index), action }));

describe('추억에서 발견하는 호봉이의 성격', () => {
  it('기록 3일 미만 또는 동률은 성격을 확정하지 않는다', () => {
    expect(memoryPersonality(memories(['learn', 'learn']))).toBeNull();
    expect(memoryPersonality(memories(['learn', 'play', 'rest']))).toBeNull();
  });

  it('교감과 휴식은 차분함, 학습은 호기심, 놀이는 활발함', () => {
    expect(memoryPersonality(memories(['care', 'rest', 'play']))).toBe('calm');
    expect(memoryPersonality(memories(['learn', 'learn', 'play']))).toBe('curious');
    expect(memoryPersonality(memories(['play', 'play', 'rest']))).toBe('lively');
  });

  it('최근 기록 30개만 쓰며 원본을 바꾸지 않는다', () => {
    const records = memories([
      ...Array<CareAction>(40).fill('learn'),
      ...Array<CareAction>(30).fill('play'),
    ]);
    const before = JSON.stringify(records);
    expect(memoryPersonality(records)).toBe('lively');
    expect(JSON.stringify(records)).toBe(before);
  });

  it('미래와 교감 날짜에 없는 행동은 성격에 반영하지 않는다', () => {
    const records: Memory[] = [
      { day: '2026-12-03', action: 'care' },
      { day: '2026-12-01', action: 'learn' },
      { day: '2026-12-02', action: 'learn' },
      { day: '2027-01-01', action: 'play' },
      { day: '2027-01-02', action: 'play' },
      { day: '2026-12-04', action: 'play' },
    ];
    const days = ['2026-12-01', '2026-12-02', '2026-12-03', '2027-01-01', '2027-01-02'];
    const before = JSON.stringify(records);
    expect(memoryPersonality(records, { days, today: '2026-12-06' })).toBe('curious');
    expect(memoryPersonality(records, { days, today: '2026-12-02' })).toBeNull();
    expect(JSON.stringify(records)).toBe(before);
  });

  it('사용자가 선택해야만 발견한 성격을 자율 행동에 반영한다', () => {
    const nest = { ...newNest(), personality: 'curious' as const };
    expect(effectivePersonality(nest, 'lively')).toBe('curious');
    expect(effectivePersonality({ ...nest, followMemory: true }, 'lively')).toBe('lively');
    expect(effectivePersonality({ ...nest, followMemory: true }, null)).toBe('curious');
  });
});
