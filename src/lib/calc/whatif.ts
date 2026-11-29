/**
 * '만약에' 비교(#42): 지금 경로와 '만약에' 경로(다음 승진 달·퇴직 예정 달을 바꿔 본 경로)의 봉급 차이.
 *
 * 새 규정 계산을 만들지 않고 기존 계산을 조합한다.
 * - 승진한 날의 호봉·봉급: promotionPreview(보수규정 제11조제2항, 별표 28 가목·비고 1 — 규정 데이터 promotionStep)
 * - 봉급 합계: lifetimeSalary(생애 봉급과 같은 코드 경로). 승진이 있으면 [임용일, 승진 전날]은 지금 계급,
 *   [승진일, 끝나는 날]은 승진한 계급으로 나눠 더한다.
 * - 승진한 뒤의 정기승급일: 지금 승급 주기 그대로(승진 전 잔여기간은 다음 승급기간에 넣는다 — 제11조제7항 본문).
 *   잔여기간 12개월 이상의 선승급(제11조제5항)과 최저·최고호봉에서 승진할 때의 단서(제11조제7항 단서)는 넣지 않는다.
 * - 끝나는 날: 퇴직 예정 달을 고르면 그 달 말일. 고르지 않으면 지금 경로의 끝나는 날이고, 지금 경로가 정년 기준이면
 *   승진한 계급·승진일로 effectiveRetirement 를 다시 본다(계급정년이 있는 직종에서 승진하면 퇴직일이 달라진다).
 * - 남은 월급날: paydayCounts.
 *
 * 봉급표는 두 경로 모두 '재직 중의 오늘'이 속한 해의 표 한 장을 쓴다(생애 봉급과 같다. 앞으로의 봉급표는 지금 표 그대로).
 * 저장하지 않는다 — 고른 달은 화면의 상태로만 있다.
 */
import type { Calendar, RulesProvider } from './calendar.ts';
import { careerOf, raisePeriodOf, type CareerProfile } from './career-profile.ts';
import { addDays, maxYmd, type Ymd } from './date.ts';
import { YEAR_MONTH_RE, monthEndOf, monthOfYmd, paydayCounts, type YearMonth } from './lifetime.ts';
import {
  minServiceDate,
  minServiceMonths,
  promotionPreview,
  type PromotionPreview,
} from './promotion.ts';
import { effectiveRetirement } from './retirement.ts';
import { lifetimeSalary } from './salary.ts';
import { raiseDate, raiseIndexOn } from './step.ts';
import { resolveCareer } from '../rules/career.ts';
import { isAvailable, type LadderRank, type Unavailable } from '../rules/types.ts';

/** 비교에 쓰는 규정: asOf 가 속한 해의 규정을 모든 해에 쓴다(앞으로의 봉급표는 지금 표 그대로) */
export function pinnedRules(rules: RulesProvider, year: number): RulesProvider {
  const fixed = rules(year);
  return () => fixed;
}

/** 'YYYY-MM' → 그 달 1일(승진은 고른 달 1일에 한 것으로 셈한다) */
export function monthStartOf(month: YearMonth): Ymd {
  if (!YEAR_MONTH_RE.test(month)) throw new Error(`연·월 형식이 아닙니다: ${month}`);
  return `${month}-01`;
}

/** 'YYYY-MM' 의 다음 달 */
export function nextMonthOf(month: YearMonth): YearMonth {
  const y = Number(month.slice(0, 4));
  const m = Number(month.slice(5, 7));
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
}

export type PromoteGate =
  | {
      open: true;
      fromRank: LadderRank;
      toRank: LadderRank;
      /** 고를 수 있는 첫 달: 오늘 뒤의 1일, 승진소요최저연수를 채우는 날 이후의 1일 중 늦은 달 */
      minMonth: YearMonth;
      /** 승진소요최저연수를 채우는 날(그 계급의 값이 없으면 null) */
      minServiceDate: Ymd | null;
      minServiceMonths: number | null;
    }
  /** 승진 시 호봉·승진소요최저연수 규정이 꺼져 있다(준비 중·해당 없음) */
  | { open: false; kind: 'rules'; offs: { label: string; off: Unavailable }[] }
  /** 계급을 고르지 않았거나 사다리에 없는 계급 */
  | { open: false; kind: 'noRank' }
  /** 바로 위 계급이 없다 */
  | { open: false; kind: 'top' }
  /** 바로 위 계급의 봉급표가 꺼져 있다(치안정감 → 치안총감 등) */
  | { open: false; kind: 'toPay'; toRank: LadderRank; off: Unavailable };

/**
 * 다음 승진(한 계급 위)을 비교할 수 있는지와 고를 수 있는 첫 달. 규정이 꺼져 있으면 그 상태와 사유를 그대로 돌려준다.
 */
export function promoteGate(
  rules: RulesProvider,
  profile: CareerProfile,
  today: Ymd,
  year: number,
): PromoteGate {
  const c = careerOf(rules, profile, year);
  const offs: { label: string; off: Unavailable }[] = [];
  if (!isAvailable(c.promotionStep)) offs.push({ label: '승진 시 호봉', off: c.promotionStep });
  if (!isAvailable(c.minService)) offs.push({ label: '승진소요최저연수', off: c.minService });
  if (offs.length > 0) return { open: false, kind: 'rules', offs };
  if (!c.rank || c.rankProblem !== null) return { open: false, kind: 'noRank' };
  if (!c.nextRank) return { open: false, kind: 'top' };
  const toPay = resolveCareer(rules(year), { ...c.sel, rank: c.nextRank.key }).pay;
  if (!isAvailable(toPay)) return { open: false, kind: 'toPay', toRank: c.nextRank, off: toPay };
  const serviceDate = minServiceDate(c, profile.rankDate);
  // 오늘 뒤의 첫 1일(오늘이 1일이어도 다음 달: 오늘은 이미 지금 경로로 '번' 날이다)
  let minMonth = nextMonthOf(monthOfYmd(today));
  if (serviceDate !== null && monthStartOf(minMonth) < serviceDate) {
    const m = monthOfYmd(serviceDate);
    minMonth = monthStartOf(m) >= serviceDate ? m : nextMonthOf(m);
  }
  return {
    open: true,
    fromRank: c.rank,
    toRank: c.nextRank,
    minMonth,
    minServiceDate: serviceDate,
    minServiceMonths: minServiceMonths(c),
  };
}

export interface WhatIfInput {
  rules: RulesProvider;
  cal: Calendar;
  profile: CareerProfile;
  /** 월급날(지급일) */
  payday: number;
  today: Ymd;
  /** 지금 경로의 끝나는 날(생애 봉급의 끝나는 날 그대로) */
  baseEnd: Ymd;
  /** 지금 경로의 끝나는 날이 정년 기준인지('plan' 이면 저장된 퇴직 예정 달 기준) */
  baseBasis: 'retirement' | 'plan';
  /** 만약에: 다음 승진 달(null 이면 지금처럼 승진 없음) */
  promoteMonth: YearMonth | null;
  /** 만약에: 퇴직 예정 달(null 이면 지금 경로의 끝나는 날) */
  retireMonth: YearMonth | null;
}

export interface WhatIfPath {
  /** 끝나는 날(그날 포함) */
  end: Ymd;
  /** 임용일~끝나는 날의 봉급 합계 추정(원 미만 버림) */
  total: number;
  /** total − 지금까지 번 봉급 */
  remaining: number;
  /** 오늘 뒤 ~ 끝나는 날의 월급날 수 */
  paydaysLeft: number;
}

export type WhatIfIssue =
  /** 승진 달이 고를 수 있는 첫 달보다 앞 */
  | 'promoteTooEarly'
  /** 승진 달이 끝나는 날(고른 퇴직 달 또는 지금 경로의 끝나는 날)보다 뒤 */
  | 'promoteAfterEnd'
  /** 승진을 비교할 수 없는 직종·계급인데 승진 달을 넘겼다 */
  | 'promoteClosed'
  /** 퇴직 달의 말일이 오늘보다 앞 */
  | 'retirePast';

export interface WhatIfResult {
  base: WhatIfPath;
  alt: WhatIfPath;
  /** 지금까지 번 봉급(두 경로가 같다) */
  earned: number;
  /** 승진한 날의 호봉·봉급(승진을 고르지 않았으면 null) */
  promotion: PromotionPreview | null;
  /** 승진한 달부터의 월 봉급 차이(승진한 날 기준. 승진을 고르지 않았으면 null) */
  monthlyDiff: number | null;
  /** alt.total − base.total(= alt.remaining − base.remaining) */
  totalDiff: number;
  /** alt.paydaysLeft − base.paydaysLeft */
  paydaysDiff: number;
  /** 승진한 계급·승진일로 다시 본 정년퇴직일이 끝나는 날이 됐다(지금 경로의 끝나는 날과 다르면 화면이 알린다) */
  endByPromotedRetirement: boolean;
  /** 승진하는 날의 호봉이 그 계급의 최고호봉(제11조제7항 단서를 넣지 않았다고 알린다) */
  promotedFromMaxStep: boolean;
  /** 승진한 계급의 계급정년 퇴직일(있으면). 고른 퇴직 달이 이보다 뒤면 화면이 알린다 */
  promotedRankLimitDate: Ymd | null;
}

/**
 * 지금 경로와 '만약에' 경로를 견준다. 봉급·정기승급이 꺼져 있으면 null(생애 봉급과 같다).
 * 고른 달이 맞지 않으면 { issue } — 화면은 고칠 때까지 숫자를 보이지 않는다.
 */
export function compareWhatIf(input: WhatIfInput): WhatIfResult | { issue: WhatIfIssue } | null {
  const { cal, profile, payday, today, baseEnd, baseBasis, promoteMonth, retireMonth } = input;
  const asOf = today < baseEnd ? today : baseEnd;
  const year = Number(asOf.slice(0, 4));
  const rules = pinnedRules(input.rules, year);

  const base = lifetimeSalary(rules, profile, asOf, baseEnd);
  if (!base) return null;
  const earned = base.earned;
  const paydaysOf = (end: Ymd) => paydayCounts(cal, payday, profile.hireDate, today, end).left;
  const basePath: WhatIfPath = {
    end: baseEnd,
    total: base.total,
    remaining: base.remaining,
    paydaysLeft: paydaysOf(baseEnd),
  };

  // 승진 없이 다닐 때의 끝나는 날(승진 달은 이 날 안에 있어야 한다)
  const plainEnd = retireMonth === null ? baseEnd : monthEndOf(retireMonth);
  if (plainEnd < today) return { issue: 'retirePast' };

  let promotion: PromotionPreview | null = null;
  let altEnd = plainEnd;
  let endByPromotedRetirement = false;
  let promotedRankLimitDate: Ymd | null = null;
  let altTotal: number;
  let promotedFromMaxStep = false;

  if (promoteMonth === null) {
    const alt = lifetimeSalary(rules, profile, asOf, altEnd);
    if (!alt) return null;
    altTotal = alt.total;
  } else {
    const gate = promoteGate(rules, profile, today, year);
    if (!gate.open) return { issue: 'promoteClosed' };
    if (!YEAR_MONTH_RE.test(promoteMonth) || promoteMonth < gate.minMonth)
      return { issue: 'promoteTooEarly' };
    const at = monthStartOf(promoteMonth);
    if (at > plainEnd) return { issue: 'promoteAfterEnd' };
    promotion = promotionPreview(rules, profile, at);
    if (!promotion || promotion.toStep === null) return { issue: 'promoteClosed' };

    const c = careerOf(rules, profile, year);
    const period = raisePeriodOf(c);
    if (period === null) return null;
    promotedFromMaxStep = isAvailable(c.pay) && promotion.fromStep >= c.pay.row.length;
    // 승진한 뒤의 기준점: 승진일에 승진 후 호봉, 다음 승급일은 지금 주기의 다음 승급일(제11조제7항 본문)
    const nextRaise = raiseDate(profile, raiseIndexOn(profile, at, period) + 1, period);
    const promoted: CareerProfile = {
      ...profile,
      rank: gate.toRank.key,
      rankDate: at,
      step: promotion.toStep,
      nextStepDate: nextRaise,
      stepAsOf: at,
      overrides: { ...profile.overrides, rankLimitDate: null },
    };
    const promotedRetire = effectiveRetirement(careerOf(rules, promoted, year), promoted);
    if (isAvailable(promotedRetire) && promotedRetire.rankLimit)
      promotedRankLimitDate = promotedRetire.rankLimit.retireDate;
    if (retireMonth === null && baseBasis === 'retirement' && isAvailable(promotedRetire)) {
      // 승진일 뒤로만(계급정년이 승진일 전으로 떨어지는 일은 없지만, 손상된 값에서도 구간이 뒤집히지 않게)
      altEnd = maxYmd(promotedRetire.retireDate, at);
      endByPromotedRetirement = true;
    }
    const before = lifetimeSalary(rules, profile, asOf, addDays(at, -1));
    // 승진한 구간: 임용일을 승진일로 둔 프로필로 [승진일, 끝나는 날]만 더한다(earned 는 0)
    const after = lifetimeSalary(rules, { ...promoted, hireDate: at }, addDays(at, -1), altEnd);
    if (!before || !after) return null;
    altTotal = before.total + after.total;
  }

  const altPath: WhatIfPath = {
    end: altEnd,
    total: altTotal,
    remaining: altTotal - earned,
    paydaysLeft: paydaysOf(altEnd),
  };
  return {
    base: basePath,
    alt: altPath,
    earned,
    promotion,
    monthlyDiff: promotion?.diff ?? null,
    totalDiff: altPath.total - basePath.total,
    paydaysDiff: altPath.paydaysLeft - basePath.paydaysLeft,
    endByPromotedRetirement: endByPromotedRetirement && altEnd !== baseEnd,
    promotedFromMaxStep,
    promotedRankLimitDate,
  };
}

/** 승진 달이 정년 안에 들어갈 수 있는 마지막 달(고른 퇴직 달 또는 지금 경로의 끝나는 날이 있는 달) */
export function promoteMaxMonth(baseEnd: Ymd, retireMonth: YearMonth | null): YearMonth {
  return retireMonth ?? monthOfYmd(baseEnd);
}
