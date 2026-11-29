/**
 * #47 기관 부여 일수와 자동 계산(부록 W). 사람은 모두 가명·합성 값이다(실제 인사정보 없음).
 * - annualLeaveBasis(연가 화면의 '자동 계산 근거')가 annualLeaveDays 와 늘 같은 일수를 말한다.
 * - 그 해 넣은 부여 일수(leave.grantOverrideHours[Y])는 그 해에만 쓰이고 다음 해로 옮겨 가지 않는다.
 * - 연가보상비 어림(#33)·연말 정리의 남은 연가도 넣은 값을 따른다.
 */
import { describe, expect, it } from 'vitest';
import { rulesFor } from '../../src/lib/rules/index.ts';
import { resolveCareer } from '../../src/lib/rules/career.ts';
import { leaveRulesOf } from '../../src/lib/calc/career-profile.ts';
import { addDays, type Ymd } from '../../src/lib/calc/date.ts';
import {
  annualLeaveBasis,
  annualLeaveDays,
  summarizeLeave,
  type LeaveRulesLike,
} from '../../src/lib/calc/leave.ts';
import { compensationYear } from '../../src/lib/calc/leave-bank.ts';
import type { PayProfile } from '../../src/lib/calc/salary.ts';
import type { LeaveData, LeaveRecord, PriorService } from '../../src/lib/store/schema.ts';

const R = rulesFor(2026);
const general = () => resolveCareer(R, { track: 'general', payTable: 'table3', rank: '7' });
const local = () => resolveCareer(R, { track: 'localGeneral', payTable: null, rank: '9' });

/** 가명 '나합성': 2022-09-01 임용, 2026-11-25 기준 재직 4년 2개월 → 자동 17일. 인사기록상 부여는 20일이라고 하자 */
const HIRE = '2022-09-01';
const TODAY = '2026-11-25';

const book = (records: LeaveRecord[] = [], grant: Record<string, number> = {}): LeaveData => ({
  records,
  grantOverrideHours: grant,
  savings: [],
  years: {},
});
let seq = 0;
function days(from: Ymd, n: number): LeaveRecord[] {
  return Array.from({ length: n }, (_, i) => {
    seq += 1;
    return {
      id: `w${seq}`,
      date: addDays(from, i),
      hours: 8,
      kind: 'day' as const,
      memo: '',
      pool: 'annual' as const,
    };
  });
}

describe('annualLeaveBasis: 자동 계산의 근거', () => {
  it('재직 4년 2개월 → 4년 이상 5년 미만 17일, 다음 구간 5년(2027-09-01)부터 20일', () => {
    const b = annualLeaveBasis(general().leave, HIRE, TODAY);
    expect(b).toMatchObject({
      asOf: TODAY,
      tenureBasis: 'day-before-use',
      tenureMonths: 50,
      creditIncluded: false,
      workedMonths: 12,
      autoDays: 17,
    });
    expect(b?.tier).toMatchObject({ fromMonths: 48, toMonths: 60, days: 17 });
    expect(b?.nextTier).toEqual({
      tier: expect.objectContaining({ fromMonths: 60, days: 20 }),
      from: '2027-09-01',
    });
  });

  it('임용한 해: 근무 개월만큼 비례(반올림)한 값이 annualLeaveDays 와 같다', () => {
    const hire = '2026-03-09';
    const b = annualLeaveBasis(general().leave, hire, TODAY);
    expect(b?.workedMonths).toBeLessThan(12);
    expect(b?.tier?.days).toBe(11);
    expect(b?.autoDays).toBe(annualLeaveDays(general().leave, hire, TODAY));
    expect(b?.autoDays).toBe(Math.floor((11 * (b?.workedMonths ?? 0)) / 12 + 0.5));
  });

  it('임용 1개월 전: 구간 없음(0일), 임용 전·퇴직 뒤에는 null', () => {
    const b = annualLeaveBasis(general().leave, '2026-11-10', TODAY);
    expect(b).toMatchObject({ tier: null, autoDays: 0 });
    expect(annualLeaveBasis(general().leave, '2027-01-01', TODAY)).toBeNull();
    expect(annualLeaveBasis(general().leave, HIRE, TODAY, '2026-06-30')).toBeNull();
  });

  it('연초 재직기간 직종(지방 일반직): 그해 처음 연가가 생긴 날 기준으로 센다', () => {
    const lr = local().leave;
    const b = annualLeaveBasis(lr, '2021-03-10', '2026-11-27');
    expect(b).toMatchObject({ tenureBasis: 'year-start', asOf: '2026-01-01', autoDays: 17 });
    expect(b?.tier?.days).toBe(17);
  });

  it('임용 전 군 복무 크레딧(#34): 게이트 전에는 넣지 않고, 그 뒤에는 넣은 재직기간으로 구간을 고른다', () => {
    const army: PriorService = { kind: 'enlisted', months: 21, days: 0 };
    const lr = leaveRulesOf(general(), army);
    expect(annualLeaveBasis(lr, '2026-03-02', '2026-04-01')).toMatchObject({
      creditIncluded: false,
      autoDays: 0,
    });
    expect(annualLeaveBasis(lr, '2026-03-02', '2026-11-27')).toMatchObject({
      creditIncluded: true,
      autoDays: 13,
    });
  });

  it('여러 임용일·날짜·직종에서 autoDays 는 annualLeaveDays 와 늘 같다', () => {
    const cases: [LeaveRulesLike, string][] = [
      [general().leave, 'general'],
      [local().leave, 'local'],
      [leaveRulesOf(general(), { kind: 'enlisted', months: 18, days: 12 }), 'credit'],
    ];
    const hires: Ymd[] = ['2016-03-02', '2020-07-15', '2021-12-31', '2025-02-03', '2026-01-02'];
    for (const [lr, name] of cases)
      for (const hire of hires)
        for (let on: Ymd = '2026-01-01'; on <= '2026-12-31'; on = addDays(on, 17)) {
          const b = annualLeaveBasis(lr, hire, on);
          if (on < hire) {
            expect(b, `${name} ${hire} ${on}`).toBeNull();
            continue;
          }
          expect(b?.autoDays, `${name} ${hire} ${on}`).toBe(annualLeaveDays(lr, hire, on));
          // 구간 일수는 근무 개월로 줄기 전의 값이다
          if (b?.tier && b.workedMonths === 12)
            expect(b.autoDays, `${name} ${hire} ${on}`).toBe(b.tier.days);
        }
  });

  it('연가 일수가 꺼진 직종(준비 중)은 근거가 없다', () => {
    const c = resolveCareer(R, { track: 'otherSpecial', payTable: null, rank: null });
    expect(c.leave.annual).toMatchObject({ status: 'pending' });
    expect(annualLeaveBasis(c.leave, HIRE, TODAY)).toBeNull();
  });
});

describe('넣은 부여 일수는 그 해에만(다음 해로 복사하지 않는다)', () => {
  const lr = general().leave;
  const leave = book(days('2026-03-02', 3), { '2026': 20 * 8 });

  it('2026년: 기관 부여 20일 · 자동 계산 17일, 남은 연가는 넣은 값으로', () => {
    const s = summarizeLeave(lr, HIRE, leave, TODAY);
    expect(s).toMatchObject({
      overridden: true,
      grantedHours: 160,
      autoHours: 136,
      usedHours: 24,
      remainingHours: 136,
      // 넣은 값을 쓰는 동안에는 '늘어나는 날' 안내를 하지 않는다
      nextChange: null,
    });
  });

  it('2027년: 같은 장부여도 그 해 칸이 없으니 자동 계산(9월 1일부터 20일)', () => {
    const s = summarizeLeave(lr, HIRE, leave, '2027-01-04');
    expect(s).toMatchObject({ year: 2027, overridden: false, grantedHours: 136, usedHours: 0 });
    expect(s.nextChange).toEqual({ date: '2027-09-01', hours: 160 });
    // 저장값은 건드리지 않는다(2026년 칸 그대로, 2027년 칸 없음)
    expect(leave.grantOverrideHours).toEqual({ '2026': 160 });
  });

  it('자동으로 되돌리기(그 해 칸을 지움)는 자동 계산으로 돌아간다', () => {
    const back = book(leave.records, {});
    expect(summarizeLeave(lr, HIRE, back, TODAY)).toMatchObject({
      overridden: false,
      grantedHours: 136,
      remainingHours: 112,
    });
  });
});

describe('연가보상비 어림(#33)도 넣은 부여 일수를 따른다', () => {
  const person: PayProfile = {
    track: 'general',
    payTable: 'table3',
    rank: '7',
    hireDate: HIRE,
    step: 6,
    nextStepDate: '2027-01-01',
    stepAsOf: '2026-01-01',
  };
  const run = (grant?: number) =>
    compensationYear({
      rules: rulesFor,
      profile: person,
      leave: book(days('2026-03-02', 14), grant === undefined ? {} : { '2026': grant * 8 }),
      year: 2026,
      today: '2026-12-31',
    });

  it('14일 쓴 해: 자동 17일이면 3일, 기관 부여 20일이면 6일을 보상 최대로 본다', () => {
    const auto = run();
    const official = run(20);
    if (auto?.kind !== 'year' || official?.kind !== 'year') throw new Error('kind');
    expect(auto.end).toMatchObject({ grantedHours: 136, remainingHours: 24, maxDays: 3 });
    expect(official.end).toMatchObject({ grantedHours: 160, remainingHours: 48, maxDays: 6 });
    // 6월 30일 판정도 같은 넣은 값(그 해 하나)으로 본다
    expect(official.mid.grantedHours).toBe(160);
    // 자동보다 크게 넣었으니 '저축연가를 더해 두었다면' 띠의 조건이 선다(문구는 넣은 값 그대로 두라고도 말한다)
    expect(official.end.overrideAboveAuto).toBe(true);
    expect(auto.end.overrideAboveAuto).toBe(false);
  });

  it('다음 해(2027) 어림은 2026년에 넣은 값을 쓰지 않는다', () => {
    const next = compensationYear({
      rules: rulesFor,
      profile: person,
      leave: book([], { '2026': 160 }),
      year: 2027,
      today: '2027-12-31',
    });
    if (next?.kind !== 'year') throw new Error('kind');
    expect(next.end.overrideAboveAuto).toBe(false);
    // 2027-12-31 의 자동 계산: 9월 1일부터 20일
    expect(next.end.grantedHours).toBe(160);
    expect(next.mid.grantedHours).toBe(136);
  });
});
