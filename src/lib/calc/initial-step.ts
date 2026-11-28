/**
 * 호봉 어림 도우미(#34)의 셈: 임용 전 군 복무로 초임호봉·첫 승급일을 어림하고, 해마다 1호봉씩 올려 오늘의 호봉과
 * 다음 승급일을 낸다(순수 함수, 직종 분기 없음 — 규정 데이터 priorService.initialStep 과 CareerRules 만 본다).
 *
 * 근거(발췌본 docs/sources/2026/):
 * - 공무원보수규정 별표 15 제1호 나목 2)·비고: 의무복무기간을 임용 계급의 근무연수로 보아 1을 더한다(3년 초과는 3년).
 *   본문: 임용 계급보다 높은 계급의 경력은 임용 계급의 경력으로 본다(부사관·장교로 가장 낮은 계급에 임용된 경우).
 * - 제8조제5항: 초임호봉에 반영되지 않은 잔여기간은 다음 승급기간에 산입한다.
 * - 제13조제1항·제3항, 업무지침 Ⅴ.1.라: 잔여기간 + (획정일 ~ 다음 승급일 전일) ≥ 승급기간이 되는 첫 '매달 1일'.
 *
 * 어림이다. 승진(별표 28)·휴직·승급제한·특별승급·형집행·복무이탈일수 감산은 넣지 않는다. 공식 호봉은 인사기록이 기준이다.
 */
import { addDays, addMonthsClamped, onOrNextDayOfMonth, type Span, type Ymd } from './date.ts';
import {
  addSpan,
  cmpSpan,
  normSpan,
  priorSpan,
  serviceSpan,
  subSpan,
  ZERO_SPAN,
} from './career-span.ts';
import type { CareerRules } from '../rules/career.ts';
import { isAvailable } from '../rules/types.ts';
import type { PriorService } from '../store/schema.ts';

export interface InitialStepInput {
  hireDate: Ymd;
  /** 현 계급 임용일. 최초 임용일과 다르고 사다리에 계급이 여럿이면 '승진함' */
  rankDate: Ymd;
  prior: PriorService | null;
  /** 같거나 높은 계급의 다른 인정 경력(환산 뒤). 도우미 화면에서만 받고 저장하지 않는다 */
  sameRank?: Span | null;
  /** 부사관·장교를 고르고 '병 복무도 있어요'라고 답했는지(그러면 준비 중) */
  mixedWithEnlisted?: boolean;
}

export interface InitialStepOk {
  status: 'ok';
  /** 임용일 호봉 */
  initial: number;
  /** 다음 승급기간에 넣는 잔여기간(제8조제5항) */
  residual: Span;
  /** 임용 계급 경력으로 센 기간(3년 상한 뒤) */
  counted: Span;
  /** 의무복무 3년 상한이 걸렸는지 */
  capped: boolean;
  /** 첫 승급일 */
  firstRaise: Ymd;
  /** 오늘의 호봉. 승진한 적이 있으면 null(별표 28 로 줄어든 만큼을 몰라 날짜만 제안한다) */
  stepToday: number | null;
  /** 오늘 뒤 처음 오는 승급일. 최고호봉에 닿았으면 null */
  nextRaise: Ymd | null;
  /** 최고호봉에 닿은 날(닿지 않았으면 null) */
  reachedMaxOn: Ymd | null;
  promoted: boolean;
  /**
   * 일까지 넣어 둘째 승급이 승급기간(12개월)보다 빨리 오는 경우의 그날(오늘이 첫 승급 전일 때만).
   * 저장되는 기준점(호봉 + 다음 승급일, 1년마다)이 이 한 번을 담지 못해 화면이 한 줄 덧붙인다
   */
  irregularSecond: Ymd | null;
}
export type InitialStepResult = InitialStepOk | { status: 'pending' | 'none'; reason: string };

export const REASON_MIXED =
  '병 복무와 부사관·장교 복무가 함께 있으면 어떻게 나눠 세는지 아직 원문으로 확인하지 못했어요.';
export const REASON_CADRE_RANK =
  '부사관·장교 경력은 계급별로 따져서(상당계급) 셈해요. 가장 낮은 계급으로 임용된 경우가 아니면 아직 도우미가 셈하지 못해요.';
export const REASON_SPECIAL =
  "산업기능요원·전문연구요원 등은 '유사경력'으로 따로 인정받아요. 아직 도우미가 셈하지 못해요.";
export const REASON_BEFORE_1990 =
  '1990년 전에 임용됐다면 그때의 규정으로 정해져서, 아직 원문을 확인하지 못했어요.';
export const REASON_NO_RAISE = '정기승급을 계산하지 않는 직종이라 도우미가 호봉을 셈하지 못해요.';

/** 승진한 적이 있는지(사다리에 계급이 여럿이고 현 계급 임용일이 최초 임용일과 다르다) */
export function isPromoted(c: CareerRules, hireDate: Ymd, rankDate: Ymd): boolean {
  return (c.ladder?.ranks.length ?? 0) > 1 && rankDate !== hireDate;
}

/**
 * 획정일(from) 뒤 첫 승급일: rest + (from ~ D 전일) ≥ 승급기간이 되는 첫 '매달 dayOfMonth일' D.
 * after 는 그날 승급하고 남는 기간(다음 승급기간에 넣는다)
 */
export function nextRaiseFrom(
  from: Ymd,
  rest: Span,
  periodMonths: number,
  dayOfMonth: number,
): { date: Ymd; after: Span } {
  const period = normSpan({ years: 0, months: periodMonths, days: 0 });
  let d = onOrNextDayOfMonth(addDays(from, 1), dayOfMonth);
  for (let i = 0; i < 60; i += 1) {
    const total = addSpan(rest, serviceSpan(from, addDays(d, -1)));
    if (cmpSpan(total, period) >= 0) return { date: d, after: subSpan(total, period) };
    d = addMonthsClamped(d, 1);
  }
  // 잔여기간은 승급기간보다 짧으므로 여기에 오지 않는다
  return { date: d, after: { ...ZERO_SPAN } };
}

export function estimateInitialStep(
  c: CareerRules,
  input: InitialStepInput,
  today: Ymd,
): InitialStepResult {
  const rule = c.priorService.initialStep;
  if (!isAvailable(rule))
    return { status: rule.status === 'none' ? 'none' : 'pending', reason: rule.reason };
  if (!isAvailable(c.stepRaise)) return { status: 'pending', reason: REASON_NO_RAISE };
  if (!isAvailable(c.pay)) return { status: 'pending', reason: c.pay.reason };
  if (input.hireDate < rule.minHireDate) return { status: 'pending', reason: REASON_BEFORE_1990 };
  const promoted = isPromoted(c, input.hireDate, input.rankDate);
  const maxStep = c.pay.row.length;

  // 1. 임용 계급 경력으로 셀 기간
  let military: Span = { ...ZERO_SPAN };
  let capped = false;
  const prior = input.prior;
  if (prior) {
    const span = priorSpan(prior);
    if (rule.mandatoryKinds.includes(prior.kind)) {
      const cap = normSpan({ years: 0, months: rule.mandatoryCapMonths, days: 0 });
      capped = cmpSpan(span, cap) > 0;
      military = capped ? cap : span;
    } else if (rule.lowestRankKinds.includes(prior.kind)) {
      if (input.mixedWithEnlisted) return { status: 'pending', reason: REASON_MIXED };
      // 임용 계급이 사다리의 가장 낮은 계급일 때만(승진했으면 임용 계급을 몰라 셈하지 않는다)
      if (promoted || c.rankIndex !== 0) return { status: 'pending', reason: REASON_CADRE_RANK };
      military = span;
    } else if (prior.kind === 'special') return { status: 'pending', reason: REASON_SPECIAL };
    else return { status: 'pending', reason: REASON_SPECIAL };
  }
  const counted = addSpan(military, input.sameRank ?? ZERO_SPAN);
  const initial = Math.min(maxStep, counted.years + 1);
  const residual: Span = { years: 0, months: counted.months, days: counted.days };

  // 2. 첫 승급일, 그 뒤 해마다(남는 기간을 다음 승급기간에 넣어 다시 찾는다)
  const { periodMonths, dayOfMonth } = c.stepRaise;
  const first = nextRaiseFrom(input.hireDate, residual, periodMonths, dayOfMonth);
  let step = initial;
  let next = first.date;
  let rest = first.after;
  let reachedMaxOn: Ymd | null = initial >= maxStep ? input.hireDate : null;
  let second: Ymd | null = null;
  for (let i = 0; i < 80 && step < maxStep && next <= today; i += 1) {
    step += 1;
    if (step >= maxStep) reachedMaxOn = next;
    const r = nextRaiseFrom(next, rest, periodMonths, dayOfMonth);
    if (i === 0) second = r.date;
    next = r.date;
    rest = r.after;
  }
  if (second === null)
    second = nextRaiseFrom(first.date, first.after, periodMonths, dayOfMonth).date;
  const irregular =
    today < first.date && second !== addMonthsClamped(first.date, periodMonths) ? second : null;
  return {
    status: 'ok',
    initial,
    residual,
    counted,
    capped,
    firstRaise: first.date,
    stepToday: promoted ? null : step,
    nextRaise: step >= maxStep ? null : next,
    reachedMaxOn,
    promoted,
    irregularSecond: irregular,
  };
}
