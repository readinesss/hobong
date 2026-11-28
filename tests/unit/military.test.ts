/**
 * #34 임용 전 군 복무와 호봉 — 계산 규칙(설계서 7.1). 기대값은 설계 검산(proto/military.ts)에서 실제로 셈한 값이고,
 * 업무지침 예시가 있는 것은 그 예시와 같다(발췌본 docs/sources/2026/pay-directive-career-military.txt).
 */
import { describe, expect, it } from 'vitest';
import { rulesFor } from '../../src/lib/rules/index.ts';
import { resolveCareer, type CareerRules } from '../../src/lib/rules/career.ts';
import { TRACK_IDS, isAvailable, type TrackId } from '../../src/lib/rules/types.ts';
import {
  addDays,
  addMonthsClamped,
  completedMonths,
  completedYears,
  onOrNextDayOfMonth,
  periodCompleteDate,
  type Span,
  type Ymd,
} from '../../src/lib/calc/date.ts';
import {
  addSpan,
  creditStatus,
  diligenceYears,
  leaveCreditOf,
  serviceCredit,
  serviceSpan,
  spanTotalMonths,
  tenureOn,
  tenureReachDate,
  ZERO_SPAN,
} from '../../src/lib/calc/career-span.ts';
import {
  estimateInitialStep,
  nextRaiseFrom,
  type InitialStepOk,
} from '../../src/lib/calc/initial-step.ts';
import { leaveRulesOf, type CareerProfile } from '../../src/lib/calc/career-profile.ts';
import {
  advanceLimitDays,
  annualLeaveDays,
  grantTimeline,
  summarizeLeave,
} from '../../src/lib/calc/leave.ts';
import { diligenceBonus, upcomingBonuses } from '../../src/lib/calc/bonus.ts';
import { buildMilestones, longLeaveNotices } from '../../src/lib/calc/milestones.ts';
import { stepOn } from '../../src/lib/calc/step.ts';
import { Calendar } from '../../src/lib/calc/calendar.ts';
import { formStepNote, homeStepWhy, priorUsage } from '../../src/lib/app/military-copy.ts';
import type { PriorService, PriorServiceKind } from '../../src/lib/store/schema.ts';
const emptyLeave = () => ({ records: [], grantOverrideHours: {}, savings: [], years: {} });

const R = rulesFor(2026);
const cal = new Calendar(rulesFor);
const S = (years: number, months: number, days = 0): Span => ({ years, months, days });
const prior = (kind: PriorServiceKind, months: number, days = 0): PriorService => ({
  kind,
  months,
  days,
});
const general = (rank = '9'): CareerRules =>
  resolveCareer(R, { track: 'general', payTable: 'table3', rank });
function ok(r: ReturnType<typeof estimateInitialStep>): InitialStepOk {
  if (r.status !== 'ok') throw new Error(`어림하지 못함: ${r.reason}`);
  return r;
}
const ARMY21 = prior('enlisted', 21);
const HIRE = '2026-03-02';
const TODAY = '2026-11-27';

/** 지금 앱(묶음 0)의 '잘 모르겠어요' 어림: 임용일 + 1년 뒤 처음 오는 1일, today 를 넘을 때까지 1년씩 */
function oldGuess(hire: Ymd, today: Ymd): Ymd {
  let c = onOrNextDayOfMonth(periodCompleteDate(hire, 12), 1);
  for (let i = 0; i < 60 && c <= today; i += 1) c = addMonthsClamped(c, 12);
  return c;
}
/** 정해진 씨앗의 의사 난수(테스트가 늘 같은 500건을 본다) */
function rng(seed: number) {
  let x = seed;
  return (n: number) => {
    x = (x * 1103515245 + 12345) % 2147483648;
    return x % n;
  };
}

describe('기간 셈 — 업무지침 제1장 Ⅱ.3.나.(2) 예시', () => {
  it('1: 사례 1 (22.1.5 임용 ~ 23.3.8) = 1년 2월 4일', () => {
    expect(serviceSpan('2022-01-05', '2023-03-08')).toEqual(S(1, 2, 4));
  });
  it('2: 사례 2 (7.2~12.31, 7.3~12.31) = 둘 다 5월 29일(30일이어도 29일)', () => {
    expect(serviceSpan('2026-07-02', '2026-12-31')).toEqual(S(0, 5, 29));
    expect(serviceSpan('2026-07-03', '2026-12-31')).toEqual(S(0, 5, 29));
  });
  it('3: 군 복무 04.10.31~07.2.4(전역일 산입) = 2년 3월 5일', () => {
    expect(serviceSpan('2004-10-31', '2007-02-04')).toEqual(S(2, 3, 5));
  });
  it('4: 정근수당 근무연수 예시 합 = 9년 9월 11일', () => {
    expect(addSpan(addSpan(S(2, 3, 5), S(0, 2)), S(7, 4, 6))).toEqual(S(9, 9, 11));
  });
  it('5: 1.31~2.28 = 1월', () => {
    expect(serviceSpan('2027-01-31', '2027-02-28')).toEqual(S(0, 1, 0));
  });
  it('29일 + 1일 = 1월', () => {
    expect(addSpan(S(0, 0, 29), S(0, 0, 1))).toEqual(S(0, 1, 0));
  });
});

describe('초임호봉 — 별표 15 제1호·업무지침 예시', () => {
  it('6: 하사 4년(의무복무 3년 상한) + 7급 상당 6월 → 7급 4호봉, 잔여 6월', () => {
    const r = ok(
      estimateInitialStep(
        general('7'),
        { hireDate: HIRE, rankDate: HIRE, prior: prior('enlisted', 48), sameRank: S(0, 6) },
        HIRE,
      ),
    );
    expect(r).toMatchObject({ initial: 4, residual: S(0, 6), counted: S(3, 6), capped: true });
  });
  it('7: 의무복무 2년 → 3호봉', () => {
    const r = ok(
      estimateInitialStep(
        general(),
        { hireDate: HIRE, rankDate: HIRE, prior: prior('enlisted', 24) },
        HIRE,
      ),
    );
    expect(r.initial).toBe(3);
  });
  it('8: 3년 정확히는 상한이 아니고, 3년 1일부터 상한(4호봉, 잔여 0)', () => {
    const at = (m: number, d: number) =>
      ok(
        estimateInitialStep(
          general(),
          { hireDate: HIRE, rankDate: HIRE, prior: prior('alternative', m, d) },
          HIRE,
        ),
      );
    expect(at(36, 0)).toMatchObject({ initial: 4, capped: false, residual: ZERO_SPAN });
    expect(at(36, 1)).toMatchObject({ initial: 4, capped: true, residual: ZERO_SPAN });
  });
  it('9: 경력 없음 2019-10-03 임용 → 첫 승급 2020-11-01, 남는 29일(업무지침 Ⅴ.1.마)', () => {
    expect(nextRaiseFrom('2019-10-03', ZERO_SPAN, 12, 1)).toEqual({
      date: '2020-11-01',
      after: S(0, 0, 29),
    });
  });
  it('10: 2026-03-02 임용, 현역병 1년 9개월 → 2호봉, 첫 승급 2026-07-01, 오늘 3호봉, 다음 2027-07-01', () => {
    const r = ok(
      estimateInitialStep(general(), { hireDate: HIRE, rankDate: HIRE, prior: ARMY21 }, TODAY),
    );
    expect(r).toMatchObject({
      initial: 2,
      residual: S(0, 9),
      firstRaise: '2026-07-01',
      stepToday: 3,
      nextRaise: '2027-07-01',
      promoted: false,
    });
    // 지금 앱의 어림은 2027-04-01 이었다
    expect(oldGuess(HIRE, TODAY)).toBe('2027-04-01');
  });
  it('설계 4.2 표의 나머지 행', () => {
    const first = (hire: Ymd, p: PriorService) =>
      ok(estimateInitialStep(general(), { hireDate: hire, rankDate: hire, prior: p }, hire))
        .firstRaise;
    expect(first('2026-03-02', prior('enlisted', 18))).toBe('2026-10-01');
    expect(first('2026-03-01', prior('enlisted', 18))).toBe('2026-09-01');
    expect(first('2026-07-15', ARMY21)).toBe('2026-11-01');
    expect(first('2026-01-02', prior('enlisted', 23, 29))).toBe('2026-02-01');
  });
  it('11: 잔여 11월 29일, 3.2 임용 → 2026-04-01', () => {
    expect(nextRaiseFrom('2026-03-02', S(0, 11, 29), 12, 1).date).toBe('2026-04-01');
  });
  it('12: 말일·윤일 임용(잔여 0) → 2027-02-01, 2029-03-01', () => {
    expect(nextRaiseFrom('2026-01-31', ZERO_SPAN, 12, 1).date).toBe('2027-02-01');
    expect(nextRaiseFrom('2028-02-29', ZERO_SPAN, 12, 1).date).toBe('2029-03-01');
    expect(nextRaiseFrom('2026-03-01', ZERO_SPAN, 12, 1).date).toBe('2027-03-01');
  });
  it('13: 경력이 최고호봉을 넘으면 최고호봉(다음 승급 없음)', () => {
    const c = general();
    const max = isAvailable(c.pay) ? c.pay.row.length : 0;
    const r = ok(
      estimateInitialStep(
        c,
        { hireDate: HIRE, rankDate: HIRE, prior: ARMY21, sameRank: S(40, 0) },
        TODAY,
      ),
    );
    expect(r.initial).toBe(max);
    expect(r.nextRaise).toBeNull();
  });
  it('14: 병역휴직 예시 — 승급대상기간 2년 7일, 정상 승급 호봉 2, 복직 뒤 다음 승급 2021-11-01', () => {
    expect(serviceSpan('2019-10-03', '2021-10-09')).toEqual(S(2, 0, 7));
    expect(stepOn({ step: 1, nextStepDate: '2020-11-01' }, '2021-10-10', 99)).toBe(2);
    expect(addMonthsClamped('2020-11-01', 12)).toBe('2021-11-01');
  });
  it('17a: 일 없이 넣은 군 복무(500건)는 첫 승급 뒤 남는 기간이 30일 미만', () => {
    const r = rng(34);
    for (let i = 0; i < 500; i += 1) {
      const hire = addDays('1995-01-01', r(365 * 31));
      const months = r(36) + 1;
      const est = ok(
        estimateInitialStep(
          general(),
          { hireDate: hire, rankDate: hire, prior: prior('enlisted', months) },
          hire,
        ),
      );
      const after = nextRaiseFrom(hire, est.residual, 12, 1).after;
      expect(spanTotalMonths(after), hire).toBe(0);
    }
  });
  it('17b: 1997-07-28 임용·군 26일 → 첫 1998-08-01, 둘째 1999-07-01(11개월) — 첫 승급 전이면 알린다', () => {
    const p = { hireDate: '1997-07-28', rankDate: '1997-07-28', prior: prior('enlisted', 0, 26) };
    const before = ok(estimateInitialStep(general(), p, '1997-08-01'));
    expect(before.firstRaise).toBe('1998-08-01');
    expect(before.irregularSecond).toBe('1999-07-01');
    // 첫 승급이 지나면 다음 승급일이 바로 그날이라 따로 알리지 않는다
    const after = ok(estimateInitialStep(general(), p, '1998-09-01'));
    expect(after).toMatchObject({ nextRaise: '1999-07-01', irregularSecond: null });
  });
  it('23: 직종별 — 일반직·경찰·해양경찰·소방은 어림, 교원·외무·군무원·그 밖·지방은 준비 중', () => {
    const okTracks: [TrackId, string][] = [
      ['general', '9'],
      ['police', '순경'],
      ['coastGuard', '순경'],
      ['fire', '소방사'],
    ];
    for (const [track, rank] of okTracks) {
      const c = resolveCareer(R, { track, payTable: track === 'general' ? 'table3' : null, rank });
      expect(isAvailable(c.priorService.initialStep), track).toBe(true);
      expect(
        estimateInitialStep(c, { hireDate: HIRE, rankDate: HIRE, prior: ARMY21 }, TODAY).status,
      ).toBe('ok');
    }
    for (const track of [
      'teacher',
      'foreign',
      'militaryCivil',
      'otherSpecial',
      'localGeneral',
    ] as TrackId[]) {
      const c = resolveCareer(R, { track, payTable: null, rank: null });
      expect(c.priorService.initialStep, track).toMatchObject({ status: 'pending' });
    }
  });
  it('24: 승진함(현 계급 임용일 ≠ 최초 임용일) → 오늘 호봉은 셈하지 않고 다음 승급일은 같다', () => {
    const plain = ok(
      estimateInitialStep(general('8'), { hireDate: HIRE, rankDate: HIRE, prior: ARMY21 }, TODAY),
    );
    const promoted = ok(
      estimateInitialStep(
        general('8'),
        { hireDate: HIRE, rankDate: '2026-09-01', prior: ARMY21 },
        TODAY,
      ),
    );
    expect(promoted).toMatchObject({ stepToday: null, promoted: true, nextRaise: plain.nextRaise });
  });
  it('25: 군 복무가 없으면 어림의 다음 승급일 = 지금 앱의 어림(무작위 임용일 500건)', () => {
    const r = rng(25);
    for (let i = 0; i < 500; i += 1) {
      const hire = addDays('1990-01-01', r(365 * 36));
      const today = addDays(hire, r(365 * 8));
      const est = ok(
        estimateInitialStep(general(), { hireDate: hire, rankDate: hire, prior: null }, today),
      );
      if (est.nextRaise !== null)
        expect(est.nextRaise, `${hire} ${today}`).toBe(oldGuess(hire, today));
    }
  });
  it('30: 부사관·장교 + 병 복무도 있음 → 준비 중. 부사관·장교로만이면 가장 낮은 계급 임용만 셈(상한 없음)', () => {
    const cadre = prior('cadre', 48);
    expect(
      estimateInitialStep(
        general(),
        { hireDate: HIRE, rankDate: HIRE, prior: cadre, mixedWithEnlisted: true },
        HIRE,
      ).status,
    ).toBe('pending');
    expect(
      ok(estimateInitialStep(general(), { hireDate: HIRE, rankDate: HIRE, prior: cadre }, HIRE))
        .initial,
    ).toBe(5);
    expect(
      estimateInitialStep(general('7'), { hireDate: HIRE, rankDate: HIRE, prior: cadre }, HIRE)
        .status,
    ).toBe('pending');
  });
  it('산업기능요원 등·1990년 전 임용 → 준비 중', () => {
    expect(
      estimateInitialStep(
        general(),
        { hireDate: HIRE, rankDate: HIRE, prior: prior('special', 34) },
        HIRE,
      ).status,
    ).toBe('pending');
    expect(
      estimateInitialStep(
        general(),
        { hireDate: '1989-12-31', rankDate: '1989-12-31', prior: ARMY21 },
        TODAY,
      ).status,
    ).toBe('pending');
  });
});

describe('재직기간 크레딧 — 연가·장기재직휴가·정근수당', () => {
  it('15·16·18: 도달일', () => {
    expect(tenureReachDate(HIRE, S(1, 9), 36)).toBe('2027-06-02');
    expect(tenureReachDate(HIRE, S(1, 9), 60)).toBe('2029-06-02');
    expect(tenureReachDate(HIRE, S(1, 6, 15), 24)).toBe('2026-08-17');
    expect(tenureReachDate(HIRE, S(2, 0), 12)).toBe(HIRE);
  });
  it('17: 크레딧 0 이면 도달일 = periodCompleteDate, 근무연수 = completedYears(500건)', () => {
    const r = rng(17);
    for (let i = 0; i < 500; i += 1) {
      const hire = addDays('1995-01-01', r(365 * 31));
      const n = 1 + r(400);
      expect(tenureReachDate(hire, ZERO_SPAN, n)).toBe(periodCompleteDate(hire, n));
      const on = addDays(hire, r(365 * 20));
      expect(diligenceYears(hire, ZERO_SPAN, on)).toBe(completedYears(hire, on));
      expect(spanTotalMonths(tenureOn(hire, ZERO_SPAN, on))).toBe(completedMonths(hire, on));
    }
  });
  it('33: 화면 예시 기간 — 2026-11-27 연가 재직기간 2년 5월 25일, 2027-01-01 정근 근무연수 2년 6월 29일', () => {
    expect(tenureOn(HIRE, S(1, 9), TODAY)).toEqual(S(2, 5, 25));
    expect(tenureOn(HIRE, ZERO_SPAN, TODAY)).toEqual(S(0, 8, 25));
    expect(tenureOn(HIRE, S(1, 9), '2027-01-01')).toEqual(S(2, 6, 29));
  });
  it('22·28·29: 형태별 — 규정 데이터 kinds·excludedKinds 그대로', () => {
    const g = general();
    const t = resolveCareer(R, { track: 'teacher', payTable: null, rank: '교원' });
    const leave = (c: CareerRules, k: PriorServiceKind) =>
      creditStatus(c.priorService.leaveCredit, k);
    const dil = (c: CareerRules, k: PriorServiceKind) =>
      creditStatus(c.priorService.diligenceCredit, k);
    expect(
      ['enlisted', 'alternative', 'conversion', 'cadre', 'special'].map((k) =>
        leave(g, k as PriorServiceKind),
      ),
    ).toEqual(['applies', 'applies', 'pending', 'applies', 'excluded']);
    expect(
      ['enlisted', 'alternative', 'conversion', 'cadre', 'special'].map((k) =>
        dil(g, k as PriorServiceKind),
      ),
    ).toEqual(['applies', 'applies', 'applies', 'applies', 'excluded']);
    // 교원: 별표 22 제3호라목1)이 산업기능요원 등을 넣으므로 '들어가지 않아요'라고 하지 않는다
    expect(dil(t, 'special')).toBe('pending');
    expect(dil(t, 'conversion')).toBe('pending');
    expect(dil(t, 'enlisted')).toBe('applies');
    expect(leave(t, 'special')).toBe('excluded');
    expect(serviceCredit(g.priorService.leaveCredit, prior('conversion', 20))).toEqual(ZERO_SPAN);
    expect(serviceCredit(g.priorService.diligenceCredit, prior('conversion', 20))).toEqual(S(1, 8));
    expect(serviceCredit(g.priorService.diligenceCredit, prior('special', 34))).toEqual(ZERO_SPAN);
    // 지방 일반직은 셋 다 준비 중(지방 원문 미대조)
    const local = resolveCareer(R, { track: 'localGeneral', payTable: null, rank: '9' });
    expect(local.priorService.leaveCredit).toMatchObject({ status: 'pending' });
    expect(local.priorService.diligenceCredit).toMatchObject({ status: 'pending' });
  });
  it('19·26: 연가 — 2026년 9일 → 13일, 게이트(임용 당일·1개월 전날 0일, 1개월 되는 날 13일)', () => {
    const c = general();
    const lr = leaveRulesOf(c, ARMY21);
    expect(annualLeaveDays(c.leave, HIRE, TODAY)).toBe(9);
    expect(annualLeaveDays(lr, HIRE, TODAY)).toBe(13);
    expect(
      ['2026-03-02', '2026-04-01', '2026-04-02'].map((d) => annualLeaveDays(lr, HIRE, d)),
    ).toEqual([0, 0, 13]);
    expect(
      ['2026-03-02', '2026-04-01', '2026-04-02'].map((d) => advanceLimitDays(lr, HIRE, d)),
    ).toEqual([5, 5, 6]);
    // 크레딧이 없는 사람과 같은 객체(지금 셈 그대로)
    expect(leaveRulesOf(c, null)).toBe(c.leave);
    expect(leaveRulesOf(c, prior('conversion', 20))).toBe(c.leave);
  });
  it('27: 부여 시점 — 2026 [1.1 0일, 4.2 13일], 2027 [1.1 15일, 6.2 16일]', () => {
    const lr = leaveRulesOf(general(), ARMY21);
    expect(grantTimeline(lr, HIRE, 2026)).toEqual([
      { from: '2026-01-01', days: 0 },
      { from: '2026-04-02', days: 13 },
    ]);
    expect(grantTimeline(lr, HIRE, 2027)).toEqual([
      { from: '2027-01-01', days: 15 },
      { from: '2027-06-02', days: 16 },
    ]);
  });
  it('장기재직휴가 5년(3일) — 2031-03-02 → 2029-06-02', () => {
    const c = general();
    const rule = c.leave.longService;
    if (!isAvailable(rule)) throw new Error('장기재직휴가 꺼짐');
    const credit = leaveCreditOf(c.priorService.leaveCredit, ARMY21);
    const with5 = longLeaveNotices(rule.tiers, HIRE, '2028-07-01', '2061-12-31', credit);
    expect(with5[0]).toMatchObject({ fromYears: 5, from: '2029-06-02', credited: true });
    const plain = longLeaveNotices(rule.tiers, HIRE, '2030-04-01', '2061-12-31');
    expect(plain[0]).toMatchObject({ fromYears: 5, from: '2031-03-02' });
    expect(plain[0]?.credited).toBeUndefined();
  });
  const profile9 = (
    p: PriorService | null,
  ): CareerProfile & { priorService: PriorService | null } => ({
    track: 'general',
    payTable: 'table3',
    rank: '9',
    hireDate: HIRE,
    rankDate: HIRE,
    birthDate: '2000-05-05',
    step: 3,
    nextStepDate: '2027-07-01',
    stepAsOf: TODAY,
    overrides: { longServiceDate: null, seniorDate: null, rankLimitDate: null },
    priorService: p,
  });
  it('20: 정근수당 2027년 1월 — 10% 216,800원 → 20% 433,600원(9급 3호봉 2,168,000원)', () => {
    const without = diligenceBonus(rulesFor, cal, profile9(null), 20, 2027, 1);
    const withMil = diligenceBonus(rulesFor, cal, profile9(ARMY21), 20, 2027, 1);
    expect(without).toMatchObject({ rate: 0.1, amount: 216_800, years: 0 });
    expect(without?.credited).toBeUndefined();
    expect(withMil).toMatchObject({ rate: 0.2, amount: 433_600, years: 2, credited: true });
  });
  it('21: 신규채용 비례는 임용일로(2026-05-01 임용, 군 24개월 → 7월 2/6 지급)', () => {
    const p = {
      ...profile9(prior('enlisted', 24)),
      hireDate: '2026-05-01',
      rankDate: '2026-05-01',
    };
    expect(diligenceBonus(rulesFor, cal, p, 20, 2026, 7)).toMatchObject({
      proration: { months: 2, of: 6 },
      rate: 0.2,
      credited: true,
    });
  });
  it('일정: 연가·정근·장기재직휴가가 바뀌는 날을 당기고, 이미 넘은 구간은 넣지 않는다(꼬리말에 "군"이 없다)', () => {
    const plain = buildMilestones(rulesFor, profile9(null), TODAY);
    const mil = buildMilestones(rulesFor, profile9(ARMY21), TODAY);
    const by = (list: typeof plain, id: string) => list.find((m) => m.id === id);
    expect(by(plain, 'leave-15')?.date).toBe('2027-03-02');
    expect(by(mil, 'leave-15')).toBeUndefined();
    expect(by(mil, 'leave-16')?.date).toBe('2027-06-02');
    expect(by(plain, 'diligence-2')?.date).toBe('2028-03-02');
    // 근무연수 2년(군 21개월 + 3개월)이 되는 날
    expect(by(mil, 'diligence-2')?.date).toBe('2026-06-02');
    expect(by(mil, 'diligence-5')?.date).toBe('2029-06-02');
    expect(by(mil, 'long-leave-5')?.date).toBe('2029-06-02');
    for (const m of mil) expect(m.detail, m.id).not.toMatch(/군|1년 9개월|21개월/);
    expect(by(mil, 'leave-16')?.detail).toContain('(임용 전 경력 포함)');
  });
});

describe('35: 크레딧이 없으면 모든 결과가 지금과 같다(모든 직종 시드 × 무작위 500건)', () => {
  it('priorService 칸이 없을 때·null 일 때·더하지 않는 형태일 때 연가·미리 쓰기·부여 시점·보너스·일정이 같다', () => {
    const r = rng(35);
    const sels: { track: TrackId; payTable: 'table3' | null; rank: string | null }[] = [];
    for (const track of TRACK_IDS) {
      const ranks = R.tracks.items[track].ladder
        ? (R.tracks.ladders[R.tracks.items[track].ladder as keyof typeof R.tracks.ladders]?.ranks ??
          [])
        : [];
      const rank = ranks.find((x) => x.selectable !== false)?.key ?? null;
      sels.push({ track, payTable: track === 'general' ? 'table3' : null, rank });
    }
    for (let i = 0; i < 500; i += 1) {
      const sel = sels[i % sels.length] as (typeof sels)[number];
      const hire = addDays('1992-01-01', r(365 * 34));
      const today = addDays(hire, r(365 * 12));
      const base = {
        ...sel,
        hireDate: hire,
        rankDate: hire,
        birthDate: '1970-01-01',
        step: 1 + r(5),
        nextStepDate: addMonthsClamped(onOrNextDayOfMonth(addDays(today, 1), 1), r(12)),
        stepAsOf: today,
        overrides: { longServiceDate: null, seniorDate: null, rankLimitDate: null },
      };
      const variants = [
        base,
        { ...base, priorService: null },
        { ...base, priorService: prior('special', 30) },
      ];
      const c = resolveCareer(rulesFor(Number(today.slice(0, 4))), sel);
      const outs = variants.map((p) => {
        const lr = leaveRulesOf(c, 'priorService' in p ? p.priorService : undefined);
        return JSON.stringify({
          annual: annualLeaveDays(lr, hire, today),
          advance: advanceLimitDays(lr, hire, today),
          timeline: grantTimeline(lr, hire, Number(today.slice(0, 4))),
          summary: summarizeLeave(lr, hire, emptyLeave(), today),
          bonuses: upcomingBonuses(rulesFor, cal, p, 20, today, 6),
          milestones: buildMilestones(rulesFor, p, today),
        });
      });
      expect(outs[1], `${sel.track} ${hire} ${today}`).toBe(outs[0]);
      // special 은 연가·정근 모두 더하지 않는 형태(일반직 등). 교원 정근에서는 '준비 중'이라 역시 더하지 않는다
      expect(outs[2], `${sel.track} ${hire} ${today}`).toBe(outs[0]);
    }
  });
});

describe('화면 문구(묶음 4) — 홈 한 줄·내 정보 한 줄', () => {
  const c = general();
  it('홈: 기간과 "군" 없이, 넣은 호봉이 임용일로만 센 호봉보다 높을 때만', () => {
    const line = homeStepWhy(c, { hireDate: HIRE, rankDate: HIRE, priorService: ARMY21 }, 3, TODAY);
    expect(line).toBe(
      '임용 1년 차인데 3호봉인 까닭 · 임용 전 경력이 호봉에 들어갔을 거예요(임용일로만 세면 1호봉).',
    );
    expect(line).not.toMatch(/군|1년 9개월|21개월/);
    expect(
      homeStepWhy(c, { hireDate: HIRE, rankDate: HIRE, priorService: null }, 3, TODAY),
    ).toBeNull();
    expect(
      homeStepWhy(c, { hireDate: HIRE, rankDate: HIRE, priorService: ARMY21 }, 1, TODAY),
    ).toBeNull();
    // 형태가 호봉 어림에 쓰이지 않으면(산업기능요원 등) 보이지 않는다
    expect(
      homeStepWhy(
        c,
        { hireDate: HIRE, rankDate: HIRE, priorService: prior('special', 34) },
        3,
        TODAY,
      ),
    ).toBeNull();
  });
  it('31: 승진한 사람(2020-03-02 9급·군 3년·두 번 승진, 넣은 호봉 8)에게는 보이지 않는다', () => {
    const c7 = general('7');
    const p = {
      hireDate: '2020-03-02',
      rankDate: '2025-03-01',
      priorService: prior('enlisted', 36),
    };
    expect(homeStepWhy(c7, p, 8, TODAY)).toBeNull();
    // 가리지 않으면 비교 대상이 틀린 '7호봉'이었다
    const hireOnly = estimateInitialStep(
      c7,
      { hireDate: '2020-03-02', rankDate: '2020-03-02', prior: null },
      TODAY,
    );
    expect(ok(hireOnly).stepToday).toBe(7);
  });
  it('32: 지킴 — 넣은 호봉 3이면 "임용일로만 세면 1호봉" 안내, 1이면 없음', () => {
    const hireOnly = estimateInitialStep(c, { hireDate: HIRE, rankDate: HIRE, prior: null }, TODAY);
    expect(ok(hireOnly)).toMatchObject({ stepToday: 1, nextRaise: '2027-04-01' });
    expect(formStepNote(3, null, null, hireOnly)).toContain('임용일로만 세면 1호봉이에요');
    expect(formStepNote(1, null, null, hireOnly)).toBeNull();
    const withMil = estimateInitialStep(
      c,
      { hireDate: HIRE, rankDate: HIRE, prior: ARMY21 },
      TODAY,
    );
    expect(formStepNote(3, ARMY21, withMil, hireOnly)).toBeNull();
    expect(formStepNote(4, ARMY21, withMil, hireOnly)).toContain('도우미 어림은 3호봉이에요');
  });
  it('이 기간을 어디에 쓰나요: 직종 이름이 아니라 규정 데이터로 ✓·✗·준비 중', () => {
    const rows = (track: TrackId, rank: string | null, k: PriorServiceKind) =>
      priorUsage(
        R,
        resolveCareer(R, { track, payTable: track === 'general' ? 'table3' : null, rank }),
        k,
      ).map((row) => [row.key, row.status]);
    expect(rows('general', '9', 'enlisted')).toEqual([
      ['initialStep', 'applies'],
      ['leave', 'applies'],
      ['diligence', 'applies'],
      ['promotion', 'none'],
    ]);
    expect(rows('general', '9', 'special')).toEqual([
      ['initialStep', 'pending'],
      ['leave', 'excluded'],
      ['diligence', 'excluded'],
      ['promotion', 'none'],
    ]);
    expect(rows('general', '9', 'cadre').at(-1)).toEqual(['promotion', 'pending']);
    expect(rows('teacher', '교원', 'special')).toEqual([
      ['initialStep', 'pending'],
      ['leave', 'excluded'],
      ['diligence', 'pending'],
    ]);
  });
});
