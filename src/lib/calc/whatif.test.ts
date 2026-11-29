/**
 * '만약에' 비교(#42) 계산 — 경계 사례. 기대값은 2026년 봉급표(별표 3·10)의 값으로 손으로 셈한 식이다.
 * 봉급은 규정 데이터에서 읽는다(monthlySalary). 독립 재계산 대조(앱 코드를 부르지 않는 셈)는
 * tests/unit/whatif-oracle.test.ts 에 있다.
 */
import { describe, expect, it } from 'vitest';
import { rulesFor } from '../rules/index.ts';
import { isAvailable } from '../rules/types.ts';
import { Calendar } from './calendar.ts';
import { careerOf, type CareerProfile } from './career-profile.ts';
import { lifetimeSalary, monthlySalary } from './salary.ts';
import {
  compareWhatIf,
  monthStartOf,
  nextMonthOf,
  promoteGate,
  promoteMaxMonth,
  type WhatIfInput,
  type WhatIfResult,
} from './whatif.ts';

const cal = new Calendar(rulesFor);
const T = '2026-11-25';
const overrides = { longServiceDate: null, seniorDate: null, rankLimitDate: null };

/** 기본 시드와 같은 9급 5호봉(다음 승급일 2027-01-01, 정년퇴직일 2056-06-30) */
const G9: CareerProfile = {
  track: 'general',
  payTable: 'table3',
  rank: '9',
  rankDate: '2022-09-01',
  hireDate: '2022-09-01',
  birthDate: '1996-04-12',
  step: 5,
  nextStepDate: '2027-01-01',
  stepAsOf: '2026-11-24',
  overrides,
};
const POLICE: CareerProfile = {
  track: 'police',
  payTable: null,
  rank: '경정',
  birthDate: '1980-08-15',
  hireDate: '2005-04-01',
  rankDate: '2020-03-01',
  step: 22,
  nextStepDate: '2027-04-01',
  overrides,
};

/** 2026년 별표 3 의 계급 열 */
function row(rank: string): readonly number[] {
  const c = careerOf(rulesFor, { track: 'general', payTable: 'table3', rank }, 2026);
  if (!isAvailable(c.pay)) throw new Error('봉급표 없음');
  return c.pay.row;
}
const pay = (rank: string, step: number) => monthlySalary(row(rank), step);

function run(over: Partial<WhatIfInput> = {}): WhatIfResult {
  const r = compareWhatIf({
    rules: rulesFor,
    cal,
    profile: G9,
    payday: 25,
    today: T,
    baseEnd: '2056-06-30',
    baseBasis: 'retirement',
    promoteMonth: null,
    retireMonth: null,
    ...over,
  });
  if (r === null || 'issue' in r) throw new Error(`결과 없음: ${JSON.stringify(r)}`);
  return r;
}
function issueOf(over: Partial<WhatIfInput>) {
  const r = compareWhatIf({
    rules: rulesFor,
    cal,
    profile: G9,
    payday: 25,
    today: T,
    baseEnd: '2056-06-30',
    baseBasis: 'retirement',
    promoteMonth: null,
    retireMonth: null,
    ...over,
  });
  return r !== null && 'issue' in r ? r.issue : null;
}

describe('만약에 비교: 승진 없음', () => {
  it('두 칸을 비우면 두 경로가 같고 차이는 0이다(생애 봉급과 같은 값)', () => {
    const r = run();
    expect(r.totalDiff).toBe(0);
    expect(r.paydaysDiff).toBe(0);
    expect(r.monthlyDiff).toBeNull();
    expect(r.promotion).toBeNull();
    expect(r.alt).toEqual(r.base);
    const life = lifetimeSalary(rulesFor, G9, T, '2056-06-30');
    expect(r.base.total).toBe(life?.total);
    expect(r.earned).toBe(life?.earned);
    expect(r.base.paydaysLeft).toBe(355);
  });
  it('퇴직 달을 지금 경로의 끝나는 달로 고르면 차이는 0이다', () => {
    expect(run({ retireMonth: '2056-06' }).totalDiff).toBe(0);
  });
  it('계급정년이 있는 직종도 승진 없이는 차이가 0이다', () => {
    const r = run({ profile: POLICE, payday: 20, baseEnd: '2034-06-30' });
    expect(r.totalDiff).toBe(0);
    expect(r.alt.end).toBe('2034-06-30');
    expect(r.endByPromotedRetirement).toBe(false);
  });
  it('입력 프로필을 바꾸지 않는다(저장하지 않는다)', () => {
    const frozen = Object.freeze({ ...G9, overrides: Object.freeze({ ...overrides }) });
    expect(() =>
      run({ profile: frozen, promoteMonth: '2027-03', retireMonth: '2050-12' }),
    ).not.toThrow();
    expect(frozen.rank).toBe('9');
  });
});

describe('만약에 비교: 승진 달', () => {
  it('정기승급일과 같은 날(1월 1일)에 승진: 승급한 호봉에서 한 호봉을 뺀다(9급 6 → 8급 5)', () => {
    const r = run({ promoteMonth: '2027-01' });
    expect(r.promotion?.date).toBe('2027-01-01');
    expect(r.promotion?.fromStep).toBe(6);
    expect(r.promotion?.toStep).toBe(5);
    expect(r.monthlyDiff).toBe(pay('8', 5) - pay('9', 6));
    expect(r.monthlyDiff).toBe(67_100);
    expect(r.paydaysDiff).toBe(0);
  });
  it('한 달 늦게 승진하면 합계 차이가 그 한 달의 월 봉급 차이만큼 준다', () => {
    const jan = run({ promoteMonth: '2027-01' });
    const feb = run({ promoteMonth: '2027-02' });
    expect(jan.totalDiff - feb.totalDiff).toBe(jan.monthlyDiff);
  });
  it('승급일이 달 가운데(15일)면 승진 뒤 그날 승진한 계급에서 오른다(일할)', () => {
    const p = { ...G9, nextStepDate: '2027-01-15' };
    const jan = run({ profile: p, promoteMonth: '2027-01' });
    const feb = run({ profile: p, promoteMonth: '2027-02' });
    expect(jan.promotion?.fromStep).toBe(5);
    expect(jan.promotion?.toStep).toBe(4);
    // 1월: 1~14일 8급 4호봉 / 15~31일 8급 5호봉 vs 9급 5호봉 / 9급 6호봉
    const altJan = (pay('8', 4) * 14) / 31 + (pay('8', 5) * 17) / 31;
    const baseJan = (pay('9', 5) * 14) / 31 + (pay('9', 6) * 17) / 31;
    expect(Math.abs(jan.totalDiff - feb.totalDiff - (altJan - baseJan))).toBeLessThanOrEqual(2);
  });
  it('퇴직하는 달에 승진: 그 한 달의 차이만 생긴다(최고호봉 9급 31 → 8급 30)', () => {
    const r = run({ promoteMonth: '2056-06' });
    expect(r.promotion?.fromStep).toBe(31);
    expect(r.promotion?.toStep).toBe(30);
    expect(r.promotedFromMaxStep).toBe(true);
    expect(r.totalDiff).toBe(pay('8', 30) - pay('9', 31));
  });
  it('최고호봉: 승진 후 계급에 그 호봉이 없으면 그 계급의 최고호봉(6급 32 → 5급 30, 별표 28 비고 1)', () => {
    const p6: CareerProfile = {
      ...G9,
      rank: '6',
      step: 32,
      nextStepDate: '2027-01-01',
      rankDate: '2015-01-01',
      hireDate: '1995-01-01',
      birthDate: '1970-01-10',
    };
    const r = run({ profile: p6, baseEnd: '2030-06-30', promoteMonth: '2027-03' });
    expect(row('6').length).toBe(32);
    expect(row('5').length).toBe(30);
    expect(r.promotion?.fromStep).toBe(32);
    expect(r.promotion?.toStep).toBe(30);
    expect(r.promotedFromMaxStep).toBe(true);
    // 승진 뒤에는 5급 최고호봉에서 오르지 않는다: 2027-03 ~ 2030-06 의 40달 모두 5급 30호봉
    const months = 40;
    expect(Math.abs(r.totalDiff - months * (pay('5', 30) - pay('6', 32)))).toBeLessThanOrEqual(1);
  });
  it('끝나는 날(정년)을 넘는 승진 달은 막는다', () => {
    expect(issueOf({ promoteMonth: '2056-07' })).toBe('promoteAfterEnd');
    // 퇴직 달을 앞당기면 그 달 뒤의 승진 달도 막는다
    expect(issueOf({ promoteMonth: '2051-01', retireMonth: '2050-12' })).toBe('promoteAfterEnd');
    expect(issueOf({ promoteMonth: '2050-12', retireMonth: '2050-12' })).toBeNull();
    expect(promoteMaxMonth('2056-06-30', null)).toBe('2056-06');
    expect(promoteMaxMonth('2056-06-30', '2050-12')).toBe('2050-12');
  });
  it('이번 달·지난 달은 고를 수 없다(오늘 뒤의 첫 1일부터)', () => {
    expect(issueOf({ promoteMonth: '2026-11' })).toBe('promoteTooEarly');
    expect(issueOf({ promoteMonth: '2026-12' })).toBeNull();
  });
});

describe('승진 칸을 열 수 있는지(promoteGate)', () => {
  it('오늘이 1일이어도 말일이어도 첫 달은 다음 달이다', () => {
    const at1 = promoteGate(rulesFor, G9, '2026-12-01', 2026);
    const atEnd = promoteGate(rulesFor, G9, '2026-11-30', 2026);
    expect(at1.open && at1.minMonth).toBe('2027-01');
    expect(atEnd.open && atEnd.minMonth).toBe('2026-12');
    expect(issueOf({ today: '2026-12-01', promoteMonth: '2026-12' })).toBe('promoteTooEarly');
  });
  it('승진소요최저연수를 채우기 전의 달은 고를 수 없다(9급 1년)', () => {
    const p = { ...G9, rankDate: '2026-06-15' };
    const g = promoteGate(rulesFor, p, T, 2026);
    expect(g.open && g.minServiceDate).toBe('2027-06-15');
    expect(g.open && g.minMonth).toBe('2027-07');
    expect(issueOf({ profile: p, promoteMonth: '2027-06' })).toBe('promoteTooEarly');
    // 채우는 날이 1일이면 그 달부터
    const q = promoteGate(rulesFor, { ...G9, rankDate: '2026-07-01' }, T, 2026);
    expect(q.open && q.minMonth).toBe('2027-07');
  });
  it("교원은 승진 시 호봉·승진소요최저연수가 '해당 없음'이라 막고 사유를 돌려준다", () => {
    const t: CareerProfile = { ...G9, track: 'teacher', payTable: null, rank: '교원' };
    const g = promoteGate(rulesFor, t, T, 2026);
    expect(g.open).toBe(false);
    if (g.open || g.kind !== 'rules') throw new Error('rules');
    expect(g.offs.map((o) => [o.label, o.off.status])).toEqual([
      ['승진 시 호봉', 'none'],
      ['승진소요최저연수', 'none'],
    ]);
    expect(g.offs.every((o) => o.off.reason.length > 0)).toBe(true);
  });
  it("외무공무원은 '준비 중', 해양경찰은 승진소요최저연수만 '준비 중'이라 막는다", () => {
    const f = promoteGate(
      rulesFor,
      { ...G9, track: 'foreign', payTable: null, rank: '6' },
      T,
      2026,
    );
    expect(!f.open && f.kind === 'rules' && f.offs.map((o) => o.off.status)).toEqual([
      'pending',
      'pending',
    ]);
    const cg = promoteGate(rulesFor, { ...POLICE, track: 'coastGuard' }, T, 2026);
    expect(!cg.open && cg.kind === 'rules' && cg.offs.map((o) => o.label)).toEqual([
      '승진소요최저연수',
    ]);
  });
  it('계급을 고르지 않았거나 바로 위 계급이 없거나 그 봉급표가 꺼져 있으면 막는다', () => {
    const none = promoteGate(rulesFor, { ...G9, rank: null }, T, 2026);
    expect(!none.open && none.kind).toBe('noRank');
    const top = promoteGate(rulesFor, { ...G9, rank: '1' }, T, 2026);
    expect(!top.open && top.kind).toBe('top');
    const toPay = promoteGate(rulesFor, { ...POLICE, rank: '치안정감' }, T, 2026);
    expect(!toPay.open && toPay.kind).toBe('toPay');
    // 막힌 칸에 승진 달을 넘겨도 숫자를 만들지 않는다
    expect(issueOf({ profile: { ...G9, rank: '1' }, promoteMonth: '2027-03' })).toBe(
      'promoteClosed',
    );
  });
});

describe('만약에 비교: 퇴직 달', () => {
  it('퇴직 달을 앞당기면 그 사이 봉급과 월급날만큼 준다(2051-01 ~ 2056-06)', () => {
    const r = run({ retireMonth: '2050-12' });
    expect(r.alt.end).toBe('2050-12-31');
    expect(r.paydaysDiff).toBe(-66);
    // 2051년은 30호봉(12달), 2052-01 부터 최고호봉 31(54달)
    expect(r.totalDiff).toBe(-(12 * pay('9', 30) + 54 * pay('9', 31)));
    expect(r.alt.remaining).toBe(r.alt.total - r.earned);
  });
  it('끝나는 날이 오늘보다 앞이면 숫자를 만들지 않는다', () => {
    expect(issueOf({ retireMonth: '2026-10' })).toBe('retirePast');
    expect(issueOf({ retireMonth: '2026-11' })).toBeNull();
  });
});

describe('만약에 비교: 계급정년', () => {
  it('정년 기준이면 승진한 계급·승진일로 계급정년을 다시 본다(경정 → 총경, 11년)', () => {
    const r = run({ profile: POLICE, payday: 20, baseEnd: '2034-06-30', promoteMonth: '2028-01' });
    expect(r.endByPromotedRetirement).toBe(true);
    // 총경 계급정년 11년: 2039-01-01 에 이르러 그 구간(1~6월)의 끝 6월 30일
    expect(r.alt.end).toBe('2039-06-30');
    expect(r.promotedRankLimitDate).toBe('2039-06-30');
    expect(r.paydaysDiff).toBe(60);
    expect(r.promotion?.toRank.key).toBe('총경');
    expect(r.monthlyDiff).toBe(602_200);
  });
  it('지금 경로가 저장된 퇴직 예정 달 기준이면 끝나는 날을 그대로 둔다', () => {
    const r = run({
      profile: POLICE,
      payday: 20,
      baseEnd: '2032-12-31',
      baseBasis: 'plan',
      promoteMonth: '2028-01',
    });
    expect(r.alt.end).toBe('2032-12-31');
    expect(r.endByPromotedRetirement).toBe(false);
  });
  it('퇴직 달을 고르면 그 달까지(승진한 계급의 계급정년보다 뒤여도 — 화면이 알린다)', () => {
    const r = run({
      profile: POLICE,
      payday: 20,
      baseEnd: '2034-06-30',
      promoteMonth: '2028-01',
      retireMonth: '2040-06',
    });
    expect(r.alt.end).toBe('2040-06-30');
    expect(r.promotedRankLimitDate).toBe('2039-06-30');
  });
});

describe('보조 함수', () => {
  it('달 계산', () => {
    expect(monthStartOf('2027-02')).toBe('2027-02-01');
    expect(nextMonthOf('2026-12')).toBe('2027-01');
    expect(nextMonthOf('2027-09')).toBe('2027-10');
    expect(() => monthStartOf('2027-13')).toThrow();
  });
});
