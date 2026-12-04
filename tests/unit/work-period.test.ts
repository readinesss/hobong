import { describe, expect, it } from 'vitest';
import { workPeriod } from '../../src/lib/character/work-period.ts';

describe('생활 계약 기간', () => {
  it('시작 전, 시작일, 종료일, 종료 후를 구별한다', () => {
    const work = { start: '2026-11-01', end: '2026-12-31' };
    expect(workPeriod(work, '2026-10-31')).toEqual({ elapsed: 0, remaining: 61, progress: 0 });
    expect(workPeriod(work, '2026-11-25')).toEqual({ elapsed: 25, remaining: 36, progress: 40 });
    expect(workPeriod(work, '2026-12-31')).toEqual({ elapsed: 61, remaining: 0, progress: 100 });
    expect(workPeriod(work, '2027-01-01')).toEqual({ elapsed: 61, remaining: -1, progress: 100 });
  });

  it('종료일 미정과 시작일 미확인 및 역전 날짜를 구별한다', () => {
    expect(workPeriod({ start: '2026-11-01', end: '' }, '2026-11-25')).toEqual({
      elapsed: 25,
      remaining: null,
      progress: null,
    });
    expect(workPeriod({ start: '', end: '' }, '2026-11-25').elapsed).toBeNull();
    expect(workPeriod({ start: '2026-12-01', end: '2026-11-01' }, '2026-11-25').progress).toBeNull();
  });
});
