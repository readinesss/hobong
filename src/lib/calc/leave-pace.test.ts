/**
 * 남은 연가 소진 페이스(#57). 근무일은 2026·2027년 규정 데이터의 공휴일(12월 25일 기독탄신일, 1월 1일)로 본다.
 * 오늘은 2026-11-25(수)로 둔다(e2e 의 시계와 같다).
 */
import { describe, expect, it } from 'vitest';
import { rulesFor } from '../rules/index.ts';
import { isAvailable } from '../rules/types.ts';
import { Calendar } from './calendar.ts';
import {
  paceYearEnd,
  planLeavePace,
  slowestFinishingPace,
  type PaceInput,
  type WorkdayCalendar,
} from './leave-pace.ts';

const cal = new Calendar(rulesFor);
const base: Omit<PaceInput, 'pace' | 'remainingHours'> = {
  cal,
  today: '2026-11-25',
  until: '2026-12-31',
  hoursPerDay: 8,
  taken: new Set(),
};
const days = (n: number) => n * 8;

describe('planLeavePace — 근무일에 페이스대로 놓기', () => {
  it('데이터: 12월 25일은 공휴일, 2027년 1월 1일도 공휴일(쉬는 날과 붙은 날 판정에 쓴다)', () => {
    expect(cal.isWorkday('2026-12-25')).toBe(false);
    expect(cal.isWorkday('2027-01-01')).toBe(false);
  });
  it('주 1일: 한 주에 쉬는 날과 붙은 날 하나(금요일, 공휴일 앞날)', () => {
    const plan = planLeavePace({ ...base, remainingHours: days(6), pace: 'week1' });
    expect(plan.planned).toEqual([
      '2026-11-27',
      '2026-12-04',
      '2026-12-11',
      '2026-12-18',
      // 12월 25일(금)이 공휴일이라 그 앞날(목)
      '2026-12-24',
      // 1월 1일이 공휴일이라 12월 31일(목)
      '2026-12-31',
    ]);
    expect(plan).toMatchObject({ days: 6, finishOn: '2026-12-31', leftDays: 0, extraHours: 0 });
    expect(plan.holidaysKnown).toBe(true);
  });
  it('주 1일로 4일이면 12월 18일에 다 쓴다', () => {
    const plan = planLeavePace({ ...base, remainingHours: days(4), pace: 'week1' });
    expect(plan.finishOn).toBe('2026-12-18');
  });
  it('주 2일: 금요일 다음으로 월요일(앞날이 쉬는 날)', () => {
    const plan = planLeavePace({ ...base, remainingHours: days(4), pace: 'week2' });
    // 첫 주는 내일(목)부터라 월요일이 없다 → 금·목
    expect(plan.planned).toEqual(['2026-11-26', '2026-11-27', '2026-11-30', '2026-12-04']);
  });
  it('주 2일 중 하루만 남았다면 가장 우선인 쉬는 날 앞날을 고른다', () => {
    const plan = planLeavePace({ ...base, remainingHours: 8, pace: 'week2' });
    expect(plan.planned).toEqual(['2026-11-27']);
  });
  it('분 단위 하루 경계와 끝자리 분을 정확히 보존한다', () => {
    for (const [remainingHours, days, extraHours] of [
      [479 / 60, 0, 479 / 60],
      [490 / 60 - 10 / 60, 1, 0],
      [481 / 60, 1, 1 / 60],
    ] as const) {
      const plan = planLeavePace({ ...base, remainingHours, pace: 'week1' });
      expect(plan).toMatchObject({ days, extraHours });
    }
  });
  it('월 2일: 반달(1~15일·16일~말일)마다 하루', () => {
    const plan = planLeavePace({ ...base, remainingHours: days(5), pace: 'month2' });
    expect(plan.planned).toEqual(['2026-11-27', '2026-12-04', '2026-12-18']);
    expect(plan).toMatchObject({ finishOn: null, leftDays: 2 });
  });
  it('연말까지 못 다 쓰면 남는 날을 센다', () => {
    const plan = planLeavePace({ ...base, remainingHours: days(10), pace: 'week1' });
    expect(plan.planned).toHaveLength(6);
    expect(plan).toMatchObject({ finishOn: null, leftDays: 4 });
  });
  it('이미 기록한 날은 고르지 않는다', () => {
    const plan = planLeavePace({
      ...base,
      remainingHours: days(1),
      pace: 'week1',
      taken: new Set(['2026-11-27']),
    });
    expect(plan.planned).toEqual(['2026-11-26']);
  });
  it('오늘은 넣지 않고 내일부터', () => {
    const plan = planLeavePace({
      ...base,
      today: '2026-11-27',
      remainingHours: days(1),
      pace: 'week1',
    });
    expect(plan.planned).toEqual(['2026-12-04']);
  });
  it('하루가 안 되는 끝자리는 놓지 않고 따로 돌려준다', () => {
    const plan = planLeavePace({ ...base, remainingHours: days(2) + 4, pace: 'week1' });
    expect(plan).toMatchObject({ days: 2, extraHours: 4, finishOn: '2026-12-04' });
  });
  it('남은 연가가 없거나(0) 넘겨 썼으면(음수) 놓을 날이 없다', () => {
    for (const remainingHours of [0, 4, -16]) {
      const plan = planLeavePace({ ...base, remainingHours, pace: 'week1' });
      expect(plan).toMatchObject({ days: 0, planned: [], finishOn: null, leftDays: 0 });
    }
  });
  it('마감일(퇴직일)이 앞서면 그날까지만', () => {
    const plan = planLeavePace({
      ...base,
      until: '2026-12-10',
      remainingHours: days(5),
      pace: 'week1',
    });
    // 12월 7일 주: 10일(목)은 다음 날이 근무일 → 앞날이 일요일인 7일(월)
    expect(plan.planned).toEqual(['2026-11-27', '2026-12-04', '2026-12-07']);
    expect(plan).toMatchObject({ leftDays: 2, until: '2026-12-10' });
  });
  it('마감일이 이미 지났으면 하나도 놓지 않는다', () => {
    const plan = planLeavePace({
      ...base,
      until: '2026-11-25',
      remainingHours: days(3),
      pace: 'week2',
    });
    expect(plan).toMatchObject({ planned: [], leftDays: 3 });
  });
  it('공휴일 데이터가 없는 해에 걸치면 holidaysKnown 이 거짓(주말만 뺐다)', () => {
    const noHolidays: WorkdayCalendar = {
      isWorkday: (d) => cal.isWeekend(d) === false,
      hasHolidayData: () => false,
    };
    const plan = planLeavePace({
      ...base,
      cal: noHolidays,
      remainingHours: days(6),
      pace: 'week1',
    });
    expect(plan.holidaysKnown).toBe(false);
    // 공휴일을 모르면 12월 25일(금)도 근무일로 본다
    expect(plan.planned).toContain('2026-12-25');
  });
});

describe('slowestFinishingPace — 다 쓸 수 있는 가장 느린 페이스', () => {
  it('월 2일로 못 다 쓰는 5일은 주 1일로', () => {
    expect(slowestFinishingPace({ ...base, remainingHours: days(5) })?.pace).toBe('week1');
  });
  it('주 2일로도 못 다 쓰면 null', () => {
    expect(slowestFinishingPace({ ...base, remainingHours: days(30) })).toBeNull();
  });
});

describe('paceYearEnd — 연말에 남는 날(leave-bank 의 yearEndSplit)', () => {
  const comp = rulesFor(2026).leave.compensation;
  const maxDays = isAvailable(comp) ? comp.maxDays : null;
  const plan = planLeavePace({ ...base, remainingHours: days(15), pace: 'week1' });
  const input = {
    plan,
    grantedHours: days(20),
    usedHours: days(5),
    hoursPerDay: 8,
    unpaidDays: null,
    capDays: null,
    compMaxDays: maxDays,
    retiringThisYear: false,
    autoCarryUnderDay: true,
  };
  it('규정 데이터에 연가보상비 상한이 있다', () => expect(maxDays).not.toBeNull());
  it('보상하지 않는 일수를 모르면 unknownUnpaid, 남는 9일은 보상·저축 몫', () => {
    const split = paceYearEnd(input);
    expect(plan.planned).toHaveLength(6);
    expect(split).toMatchObject({
      wholeDays: 9,
      poolDays: 9,
      lapseUnpaidDays: 0,
      unknownUnpaid: true,
    });
  });
  it('보상하지 않는 일수(15일)를 넣었으면 그 안에서 남는 날은 사라진다', () => {
    // 부여 20일 − 보상하지 않는 15일 = 5일까지만 보상·저축 몫, 남는 9일 중 4일은 사라진다
    const split = paceYearEnd({ ...input, unpaidDays: 15 });
    expect(split).toMatchObject({ poolDays: 5, lapseUnpaidDays: 4, unknownUnpaid: false });
  });
  it('연가보상비가 없는 직종은 셈하지 않는다', () => {
    expect(paceYearEnd({ ...input, compMaxDays: null })).toBeNull();
  });
});

describe('이 기기 편의 값: 연가 페이스', () => {
  it('leavePace 는 아는 페이스만 받는다', async () => {
    const { parsePrefs } = await import('../app/prefs.svelte.ts');
    expect(parsePrefs('{"leavePace":"week2"}')).toEqual({ leavePace: 'week2' });
    expect(parsePrefs('{"leavePace":"daily"}')).toEqual({});
  });
});
