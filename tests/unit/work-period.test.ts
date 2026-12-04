import { describe, expect, it } from 'vitest';
import {
  monthlyRecordedPay,
  nextRegularPayday,
  workPeriod,
  recordedCareer,
} from '../../src/lib/character/work-period.ts';

import { emptyWork } from '../../src/lib/character/life.ts';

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
    expect(
      workPeriod({ start: '2026-12-01', end: '2026-11-01' }, '2026-11-25').progress,
    ).toBeNull();
  });
});

it('정기 지급일은 짧은 달 말일과 당일 및 계약 종료를 구별한다', () => {
  const work = { payday: 31, start: '', end: '' };
  expect(nextRegularPayday(work, '2026-02-27')).toEqual({ date: '2026-02-28', remaining: 1 });
  expect(nextRegularPayday(work, '2026-02-28')).toEqual({ date: '2026-02-28', remaining: 0 });
  expect(nextRegularPayday(work, '2026-03-01')).toEqual({ date: '2026-03-31', remaining: 30 });
  expect(nextRegularPayday({ ...work, end: '2026-02-27' }, '2026-02-26')).toBeNull();
  expect(nextRegularPayday({ ...work, payday: null }, '2026-02-27')).toBeNull();
});

it('이번 달 지급 원장은 미래와 취소 기록을 제외한다', () => {
  const work = emptyWork();
  expect(monthlyRecordedPay(work, '2026-12-04')).toBeNull();
  work.ledger = [
    { day: '2026-11-30', kind: 'pay', amount: 100, note: '' },
    { day: '2026-12-01', kind: 'pay', amount: 200, note: '' },
    { day: '2026-12-02', kind: 'pay', amount: 300, note: '', voided: true },
    { day: '2026-12-05', kind: 'pay', amount: 400, note: '' },
  ];
  expect(monthlyRecordedPay(work, '2026-12-04')).toBe(200);
});

it('경력 달력 구간은 중복 기록과 미래 날짜를 제외하고 미확인을 구별한다', () => {
  const work = { ...emptyWork(), role: 'worker' as const };
  const first = { ...work, start: '2026-11-01', end: '2026-11-20' };
  const current = { ...work, start: '2026-11-15', end: '2026-12-31' };
  expect(recordedCareer([first, first], current, '2026-11-25')).toEqual({
    days: 25,
    unknown: 0,
  });
  expect(recordedCareer([{ ...first, end: '' }], null, '2026-11-25')).toEqual({
    days: null,
    unknown: 1,
  });
  expect(recordedCareer([], { ...current, start: '2026-12-01' }, '2026-11-25')).toEqual({
    days: 0,
    unknown: 0,
  });
  expect(recordedCareer([{ ...first, role: 'rest' }], current, '2026-11-25').days).toBe(11);
});
