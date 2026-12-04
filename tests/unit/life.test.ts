import { describe, expect, it } from 'vitest';
import {
  appendLedger,
  ROLES,
  initialLeave,
  weeklyWorkMinutes,
  contractPayEstimate,
  bond,
  manualLeaveBalance,
  emptyLife,
  emptyWork,
  lifeForm,
  readLife,
  recordWork,
  recordedPay,
  workMinutes,
} from '../../src/lib/character/life.ts';

describe('공통 생활 성장과 근무 기록', () => {
  it('직종 전환은 교감 기록과 이전 조건을 보존한다', () => {
    const start = bond(emptyLife(), '2026-12-04');
    const a = recordWork(start, { ...emptyWork(), role: 'intern', leave: 0 });
    if (!a) throw new Error('record');
    const b = recordWork(a, { ...emptyWork(), role: 'civil', route: 'policeGeneral' });
    if (!b) throw new Error('record');
    expect(b.days).toEqual(start.days);
    expect(b.history[0]?.leave).toBe(0);
    expect(b.current?.leave).toBeNull();
    expect(readLife(JSON.stringify(b))).toEqual(b);
    expect(bond(b, '2026-12-04')).toBe(b);
    expect(lifeForm(60)).toBe('phoenix');
  });

  it('공간과 기관별 조건을 보존하고 비공무원의 입직 경로를 분리한다', () => {
    const data = recordWork(
      { ...emptyLife(), room: 'garden' },
      {
        ...emptyWork(),
        role: 'worker',
        route: 'policeGeneral',
        conditions: [{ name: '특별휴가', value: '120분' }],
      },
    );
    expect(data?.current?.route).toBe('unknown');
    expect(data?.current?.conditions).toEqual([{ name: '특별휴가', value: '120분' }]);
    expect(readLife(JSON.stringify(data))?.room).toBe('garden');
  });

  it('잘못된 값과 미래 버전을 받아들이지 않는다', () => {
    expect(readLife('{"version":2}')).toBeNull();
    expect(recordWork(emptyLife(), { ...emptyWork(), pay: -1 })).toBeNull();
    expect(
      recordWork(emptyLife(), { ...emptyWork(), start: '2026-12-05', end: '2026-12-04' }),
    ).toBeNull();
  });

  it('사용자 확인 기준일 이후의 휴가만 반영하고 급여는 분리한다', () => {
    const base = { ...emptyWork(), leave: 600, leaveAt: '2026-12-01' };
    const used = appendLedger(base, { day: '2026-12-02', kind: 'leave', amount: 120, note: '' });
    if (!used) throw new Error('record');
    const credited = appendLedger(used, {
      day: '2026-12-03',
      kind: 'leaveCredit',
      amount: 60,
      note: '',
    });
    if (!credited) throw new Error('record');
    const paid = appendLedger(credited, {
      day: '2026-12-03',
      kind: 'pay',
      amount: 1000000,
      note: '',
    });
    if (!paid) throw new Error('record');
    const past = appendLedger(paid, { day: '2026-12-01', kind: 'leave', amount: 60, note: '' });
    if (!past) throw new Error('record');
    expect(manualLeaveBalance(past)).toBe(540);
    expect(manualLeaveBalance({ ...past, leaveAt: '' })).toBeNull();
    expect(manualLeaveBalance({ ...past, leave: 0 })).toBe(-60);
    expect(appendLedger(base, { day: '2026-12-02', kind: 'pay', amount: -1, note: '' })).toBeNull();
  });

  it('자정을 넘기는 근무시간과 미확인을 구별한다', () => {
    expect(workMinutes({ ...emptyWork(), workStart: '22:00', workEnd: '06:00', rest: 60 })).toBe(
      420,
    );
    expect(workMinutes(emptyWork())).toBeNull();
  });
});

describe('직군 공통 초기 휴가와 계약 급여 참고', () => {
  it('이미 사용한 휴가는 기준일까지 중복 차감하지 않고 원문을 보존한다', () => {
    const work = initialLeave(
      { ...emptyWork(), role: 'intern', leaveAt: '2026-06-30' },
      1200,
      430,
      360,
    );
    if (!work) throw new Error('initial');
    const a = appendLedger(work, { day: '2026-06-30', kind: 'leave', amount: 30, note: '' });
    if (!a) throw new Error('ledger');
    const b = appendLedger(a, { day: '2026-07-01', kind: 'leave', amount: 60, note: '' });
    if (!b) throw new Error('ledger');
    expect(manualLeaveBalance(b)).toBe(710);
    expect(recordWork(emptyLife(), b)?.current).toEqual(b);
    expect(initialLeave(emptyWork(), 0, 0, 360)).toBeNull();
    expect(initialLeave({ ...emptyWork(), leaveAt: '2026-06-30' }, 0, 0, 360)?.leave).toBe(0);
  });
  it('야간 일정과 시급·일급·월급·연봉을 실제 지급액과 분리한다', () => {
    const work = {
      ...emptyWork(),
      workStart: '22:00',
      workEnd: '06:00',
      rest: 60,
      weeklyDays: 3,
      pay: 10000,
      payUnit: 'hour' as const,
    };
    expect(weeklyWorkMinutes(work)).toBe(1260);
    expect(contractPayEstimate(work, 12)).toBe(840000);
    expect(contractPayEstimate(work, null)).toBeNull();
    expect(contractPayEstimate({ ...work, payUnit: 'day' }, 12)).toBe(120000);
    expect(contractPayEstimate({ ...work, payUnit: 'month' }, null)).toBe(10000);
    expect(contractPayEstimate({ ...work, payUnit: 'year', pay: 24000000 }, null)).toBe(2000000);
  });
});

it('모든 직군은 동일한 교감 기회를 가지며 전환 후 기존 기록을 보존한다', () => {
  let state = emptyLife();
  for (const role of ROLES) {
    const next = recordWork(state, { ...emptyWork(), role, title: role });
    if (!next) throw new Error('role');
    state = bond(next, '2026-12-04');
    expect(state.days).toEqual(['2026-12-04']);
    expect(readLife(JSON.stringify(state))).toEqual(state);
  }
  expect(state.history.map((work) => work.role)).toEqual(ROLES.slice(0, -1));
  expect(state.current?.role).toBe('other');
});

it('미래 기록은 보존하되 현재 잔액과 실제 지급 합계에서 제외한다', () => {
  const work = {
    ...emptyWork(),
    leave: 480,
    leaveAt: '2026-12-01',
    ledger: [
      { day: '2026-12-02', kind: 'leave' as const, amount: 60, note: '' },
      { day: '2026-12-10', kind: 'leave' as const, amount: 120, note: '' },
      { day: '2026-12-10', kind: 'pay' as const, amount: 10000, note: '' },
    ],
  };
  expect(manualLeaveBalance(work, '2026-12-04')).toBe(420);
  expect(manualLeaveBalance(work, '2026-11-30')).toBeNull();
  expect(manualLeaveBalance(work)).toBe(300);
  expect(recordedPay(work, '2026-12-04')).toBe(0);
  expect(recordedPay(work, '2026-12-10')).toBe(10000);
  expect(recordWork(emptyLife(), work)?.current?.ledger).toEqual(work.ledger);
});
