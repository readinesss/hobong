import { describe, expect, it } from 'vitest';
import {
  companionMoment,
  companionWelcome,
  companionEventIdle,
  workCompanionContext,
} from '../../src/lib/character/companion-context.ts';
import { emptyWork } from '../../src/lib/character/life.ts';

describe('평생 동반자의 생활 맥락', () => {
  it('저장된 교감만 반영하고 오랜 부재에도 부담을 주지 않는다', () => {
    const today = '2026-12-04';
    const days = ['2026-11-20', '2026-12-05', 'invalid'];
    expect(companionWelcome([], today)).toContain('오늘부터');
    expect(companionWelcome(days, today)).toContain('다시 만나서 반가워요');
    expect(companionWelcome(['2026-12-03'], today)).toContain('또 만났네요');
    expect(companionWelcome([today], today)).toContain('오늘도 함께해서');
    expect(companionWelcome(days, 'invalid')).toBe('');
    expect(days).toEqual(['2026-11-20', '2026-12-05', 'invalid']);
  });
  it('생활 맥락에 맞는 몸짓과 연속 반복 방지를 적용한다', () => {
    expect(companionEventIdle('raise', null)).toBe('hop');
    expect(companionEventIdle('leave', null)).toBe('sway');
    expect(companionEventIdle('raise', 'hop')).not.toBe('hop');
  });
  it('맥락이 없으면 기존 일과 대사를 유지한다', () => {
    expect(companionMoment({}, 'INTJ')).toBeNull();
  });
  it('우선순위와 놀이 성향별 대사를 구분한다', () => {
    expect(companionMoment({ retired: true, payday: true }, 'ENFP')?.event).toBe('retired');
    expect(companionMoment({ raise: true, payday: true }, 'INTJ')?.event).toBe('raise');
    expect(companionMoment({ leave: true }, 'INTJ')?.line).not.toBe(
      companionMoment({ leave: true }, 'ENFP')?.line,
    );
    expect(companionMoment({ payday: true }, 'INTJ')?.line).toContain('예정');
  });
  it('공무직 계약 시작·종료·급여일은 입력된 날짜로만 반응한다', () => {
    const work = {
      ...emptyWork(),
      role: 'worker' as const,
      start: '2026-12-01',
      end: '2026-12-31',
      payday: 25,
    };
    expect(workCompanionContext(work, '2026-12-01').firstDay).toBe(true);
    expect(workCompanionContext(work, '2026-12-25').payday).toBe(true);
    expect(workCompanionContext(work, '2026-12-25').recordedPay).toBe(false);
    expect(workCompanionContext(work, '2026-12-31').contractEnd).toBe(true);
    expect(companionMoment(workCompanionContext(work, '2027-01-25'))).toBeNull();
    expect(companionMoment(workCompanionContext(null, '2026-12-25'))).toBeNull();
  });
});
