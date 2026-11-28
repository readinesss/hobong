/**
 * 임용 전 군 복무(#34)를 재직기간·근무연수에 더하는 기간 셈(순수 함수).
 *
 * 기간은 date.ts 의 Span{years, months, days} 를 그대로 쓴다. 더하고 빼는 셈은 공무원보수 등의 업무지침
 * 제1장 Ⅱ.3.나.(2)의 규칙을 따른다: 역(曆)에 따라 세고, 12월은 1년·30일은 1월로 올리며, 남는 날이 30일이 되어도 29일로 둔다.
 *
 * 크레딧(더할 기간)이 0 이면 모든 함수가 지금의 임용일 셈(completedMonths·periodCompleteDate)과 같은 값을 낸다
 * — 군 복무를 넣지 않은 사람의 결과는 한 글자도 바뀌지 않는다(테스트가 묶는다).
 */
import {
  addDays,
  completedMonths,
  diffDays,
  periodCompleteDate,
  spanBetween,
  type Span,
  type Ymd,
} from './date.ts';
import {
  isAvailable,
  type Avail,
  type PriorServiceKind,
  type ServiceCreditRule,
} from '../rules/types.ts';
import type { PriorService } from '../store/schema.ts';

export const ZERO_SPAN: Span = Object.freeze({ years: 0, months: 0, days: 0 });

/** 12월=1년, 30일=1월로 올린다. 결과는 days < 30, months < 12 */
export function normSpan(s: Span): Span {
  let { years, months, days } = s;
  months += Math.floor(days / 30);
  days %= 30;
  years += Math.floor(months / 12);
  months %= 12;
  return { years, months, days };
}

export function addSpan(a: Span, b: Span): Span {
  return normSpan({
    years: a.years + b.years,
    months: a.months + b.months,
    days: a.days + b.days,
  });
}

/** a − b (a ≥ b 를 가정, 둘 다 normSpan 한 값). 모자라면 30일=1월, 12월=1년을 빌린다 */
export function subSpan(a: Span, b: Span): Span {
  let days = a.days - b.days;
  let months = a.months - b.months;
  let years = a.years - b.years;
  if (days < 0) {
    days += 30;
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }
  return { years, months, days };
}

/** 개월 수(years×12 + months). 남는 날은 버린다 */
export function spanTotalMonths(s: Span): number {
  const n = normSpan(s);
  return n.years * 12 + n.months;
}

/** a 와 b 의 앞뒤(음수: a 가 짧다) */
export function cmpSpan(a: Span, b: Span): number {
  const x = normSpan(a);
  const y = normSpan(b);
  return spanTotalMonths(x) - spanTotalMonths(y) || x.days - y.days;
}

export function isZeroSpan(s: Span): boolean {
  return s.years === 0 && s.months === 0 && s.days === 0;
}

/**
 * from~to(양끝 포함)의 기간. spanBetween(from, to 다음 날)에서 남는 날을 29일로 자른다
 * (업무지침 사례 2 "실제일수가 30일이 될지라도 29일로 산정", 군 복무는 전역일도 산입).
 */
export function serviceSpan(from: Ymd, to: Ymd): Span {
  if (to < from) return { ...ZERO_SPAN };
  const s = spanBetween(from, addDays(to, 1));
  return normSpan({ ...s, days: Math.min(29, s.days) });
}

/** 저장된 군 복무 칸(개월 + 일)을 기간으로 */
export function priorSpan(prior: PriorService | null | undefined): Span {
  if (!prior) return { ...ZERO_SPAN };
  return normSpan({ years: 0, months: prior.months, days: prior.days });
}

/**
 * 이 규칙(연가·정근)에서 그 복무 형태가 어떻게 되는지: 'applies' 더함, 'excluded' 원문으로 확인된 미산입,
 * 'pending' 원문 미확인(두 목록에 모두 없거나 규칙이 꺼져 있다). 화면의 ✓·✗·준비 중은 이것 하나로 만든다
 */
export type CreditStatus = 'applies' | 'excluded' | 'pending';
export function creditStatus(rule: Avail<ServiceCreditRule>, kind: PriorServiceKind): CreditStatus {
  if (!isAvailable(rule)) return 'pending';
  if (rule.kinds.includes(kind)) return 'applies';
  if (rule.excludedKinds.includes(kind)) return 'excluded';
  return 'pending';
}

/** 이 규칙에 들어가는 군 복무 기간. 형태가 규칙의 kinds 에 없거나 규칙이 꺼져 있으면 0 */
export function serviceCredit(
  rule: Avail<ServiceCreditRule>,
  prior: PriorService | null | undefined,
): Span {
  if (!prior || creditStatus(rule, prior.kind) !== 'applies') return { ...ZERO_SPAN };
  return priorSpan(prior);
}

/** on 현재(그 전날까지)의 재직기간 + credit. on 이 임용일이거나 앞이면 credit 만 */
export function tenureOn(hire: Ymd, credit: Span, on: Ymd): Span {
  if (on <= hire) return normSpan(credit);
  return addSpan(serviceSpan(hire, addDays(on, -1)), credit);
}

/**
 * 재직기간(credit 포함)이 처음 months 개월 이상이 되는 날. 이미 넘었으면 임용일.
 * credit 이 0 이면 periodCompleteDate(hire, months) 와 같다.
 */
export function tenureReachDate(hire: Ymd, credit: Span, months: number): Ymd {
  if (isZeroSpan(credit)) return periodCompleteDate(hire, months);
  if (spanTotalMonths(credit) >= months) return hire;
  let lo = hire;
  let hi = periodCompleteDate(hire, months);
  while (lo < hi) {
    const mid = addDays(lo, Math.floor(diffDays(lo, hi) / 2));
    if (spanTotalMonths(tenureOn(hire, credit, mid)) >= months) hi = mid;
    else lo = addDays(mid, 1);
  }
  return lo;
}

/**
 * 연가 쪽 크레딧(연가 일수·미리 쓰기·장기재직휴가). 임용일부터 센 재직이 startsAfterMonths 가 되는 날부터 더한다
 * (그 전에는 지금 셈 그대로 — 처음 연가가 생기는 날을 앞당기지 않는다, 규정 데이터 leaveCredit.startsAfterMonths)
 */
export interface LeaveCredit {
  span: Span;
  startsAfterMonths: number;
}

/** 연가 쪽 크레딧. 더할 기간이 없으면 null(지금 셈 그대로) */
export function leaveCreditOf(
  rule: Avail<ServiceCreditRule>,
  prior: PriorService | null | undefined,
): LeaveCredit | null {
  const span = serviceCredit(rule, prior);
  if (isZeroSpan(span) || !isAvailable(rule)) return null;
  return { span, startsAfterMonths: rule.startsAfterMonths ?? 0 };
}

/** 연가 쪽 크레딧이 그날 켜져 있는지(임용일부터 센 재직이 startsAfterMonths 이상) */
export function leaveCreditActive(credit: LeaveCredit | null, hire: Ymd, on: Ymd): boolean {
  return credit !== null && completedMonths(hire, on) >= credit.startsAfterMonths;
}

/** 연가 구간을 고르는 재직 개월 수. 크레딧이 켜져 있지 않으면 completedMonths(hire, on) 그대로 */
export function leaveTenureMonths(credit: LeaveCredit | null, hire: Ymd, on: Ymd): number {
  if (!credit || !leaveCreditActive(credit, hire, on)) return completedMonths(hire, on);
  return spanTotalMonths(tenureOn(hire, credit.span, on));
}

/** 연가 쪽 재직이 months 개월에 처음 닿는 날(크레딧 게이트 포함). 크레딧이 없으면 periodCompleteDate */
export function leaveReachDate(credit: LeaveCredit | null, hire: Ymd, months: number): Ymd {
  const plain = periodCompleteDate(hire, months);
  if (!credit) return plain;
  const gate = periodCompleteDate(hire, credit.startsAfterMonths);
  const withCredit = tenureReachDate(hire, credit.span, months);
  const reach = withCredit > gate ? withCredit : gate;
  // 게이트 전에 크레딧 없이 이미 닿는 구간(0개월 등)은 그날 그대로
  return plain < reach ? plain : reach;
}

/** 크레딧이 켜지는 날(임용 startsAfterMonths 개월). 크레딧이 없으면 null */
export function leaveCreditGate(credit: LeaveCredit | null, hire: Ymd): Ymd | null {
  return credit ? periodCompleteDate(hire, credit.startsAfterMonths) : null;
}

/** 정근수당 근무연수(만 년). 크레딧이 0 이면 completedYears(hire, basis) 와 같다 */
export function diligenceYears(hire: Ymd, credit: Span, basis: Ymd): number {
  if (isZeroSpan(credit)) return Math.floor(completedMonths(hire, basis) / 12);
  return tenureOn(hire, credit, basis).years;
}
