/**
 * 연가 계산 (국가공무원 복무규정 제15조~제17조, 복무·징계 예규 제8장).
 * 장부는 시간 단위(1일 = 8시간)로 다뤄 반일·시간 연가의 소수 오차를 없앤다.
 */
import {
  addDays,
  completedMonths,
  diffDays,
  formatYmd,
  periodCompleteDate,
  weekdayName,
  yearOf,
  type Ymd,
} from './date.ts';
import type { Calendar } from './calendar.ts';
import { addHours, formatDuration, isMinuteHours, minutesOf } from './duration.ts';
import {
  leaveCreditActive,
  leaveCreditGate,
  leaveReachDate,
  leaveTenureMonths,
  type LeaveCredit,
} from './career-span.ts';
import {
  isAvailable,
  type Avail,
  type LeaveRules,
  type LeaveUnitsRules,
  type MonthTier,
} from '../rules/types.ts';
import type { LeaveData, LeaveKind, LeaveRecord } from '../store/schema.ts';

/**
 * 연가 계산이 받는 규정. 기본 구역(LeaveRules)도, 직종별 해석 결과(CareerRules['leave'])도 받는다.
 * 꺼진 항목(pending·none)이면 숫자를 만들지 않는다: 연가 일수는 자동 부여 0(직접 넣기),
 * 미리 쓰기·연가보상비는 null(연가보상비 금액은 leave-bank.ts 의 compensationAmount). 첫해 비례(firstYear)는 연가 일수를 따라간다.
 */
export interface LeaveRulesLike {
  annual: Avail<LeaveRules['annual']>;
  /** halfDayHours 가 null 이면 반일 연가 단위를 확인하지 못한 직종이다(새 반일 기록을 받지 않는다) */
  units: LeaveUnitsRules;
  firstYear: LeaveRules['firstYear'];
  advance: Avail<LeaveRules['advance']>;
  compensation: Avail<LeaveRules['compensation']>;
  /**
   * 임용 전 군 복무를 연가 재직기간에 더할 때(#34). 없거나 null 이면 임용일로만 센다(지금 셈 그대로).
   * 크레딧은 임용 startsAfterMonths 개월이 되는 날부터 더한다(처음 연가가 생기는 날은 그대로)
   */
  credit?: LeaveCredit | null;
}

export function tierDays(tiers: readonly MonthTier[], months: number): number {
  for (const tier of tiers) {
    if (months >= tier.fromMonths && (tier.toMonths === null || months < tier.toMonths)) {
      return tier.days;
    }
  }
  return 0;
}

function roundHalfUp(value: number): number {
  return Math.floor(value + 0.5);
}

/**
 * year년에 실제 근무하는 개월 수(복무규정 제17조제2항: 연도 중 임용되거나 퇴직하는 경우).
 * 임용한 해는 임용일부터, 퇴직하는 해는 퇴직일까지 역(曆)에 따라 세고,
 * 남는 날이 minDaysForMonth일 이상이면 1개월로 친다.
 */
export function serviceMonthsInYear(
  hireDate: Ymd,
  year: number,
  minDaysForMonth: number,
  retireDate?: Ymd,
): number {
  const jan1 = formatYmd({ y: year, m: 1, d: 1 });
  const nextJan1 = formatYmd({ y: year + 1, m: 1, d: 1 });
  const start = hireDate > jan1 ? hireDate : jan1;
  const afterRetire = retireDate !== undefined ? addDays(retireDate, 1) : nextJan1;
  const end = afterRetire < nextJan1 ? afterRetire : nextJan1;
  if (end <= start) return 0;
  let months = completedMonths(start, end);
  const rest = diffDays(periodCompleteDate(start, months), end);
  if (rest >= minDaysForMonth) months += 1;
  return Math.min(12, months);
}

/** 임용한 해에 실제 근무한 개월 수 */
export function firstYearMonths(hireDate: Ymd, minDaysForMonth: number): number {
  return serviceMonthsInYear(hireDate, yearOf(hireDate), minDaysForMonth);
}

/**
 * 사용 직전일 기준(국가 복무 예규)으로 센, on 날짜의 그 해 연가 일수.
 * 재직기간 구간이 on 당일에 바뀌면 바뀐 일수를 쓰고, 임용한 해와 정년퇴직하는 해에는 근무 개월 수만큼만(반올림).
 */
function dayBeforeUseDays(
  rules: LeaveRulesLike,
  tiers: readonly MonthTier[],
  hireDate: Ymd,
  on: Ymd,
  retireDate?: Ymd,
): number {
  const base = tierDays(tiers, leaveTenureMonths(rules.credit ?? null, hireDate, on));
  if (base === 0) return 0;
  const worked = serviceMonthsInYear(
    hireDate,
    yearOf(on),
    rules.firstYear.minDaysForMonth,
    retireDate,
  );
  if (worked < 12) return roundHalfUp((base * worked) / 12);
  return base;
}

export interface GrantStep {
  /** 이 날부터 */
  from: Ymd;
  /** 그 해 연가 일수가 이만큼이 된다 */
  days: number;
}

/**
 * 한 해 동안 사용 직전일 기준의 일수가 바뀌는 시점들(1월 1일 값 포함, 변화가 있을 때만).
 * tenureBasis 와 무관한 원래의 단계다 — 'year-start' 는 이것의 처음 0 이 아닌 단계만 쓰고 그 뒤는 '준비 중'으로 알린다.
 */
function dayBeforeUseTimeline(
  rules: LeaveRulesLike,
  tiers: readonly MonthTier[],
  hireDate: Ymd,
  year: number,
  retireDate?: Ymd,
): GrantStep[] {
  const jan1 = formatYmd({ y: year, m: 1, d: 1 });
  const dec31 = formatYmd({ y: year, m: 12, d: 31 });
  const candidates = new Set<Ymd>([jan1]);
  const credit = rules.credit ?? null;
  const gate = leaveCreditGate(credit, hireDate);
  if (gate !== null && gate >= jan1 && gate <= dec31) candidates.add(gate);
  for (const tier of tiers) {
    const date = leaveReachDate(credit, hireDate, tier.fromMonths);
    if (date >= jan1 && date <= dec31) candidates.add(date);
  }
  const steps: GrantStep[] = [];
  for (const date of [...candidates].sort()) {
    const outside = date < hireDate || (retireDate !== undefined && date > retireDate);
    const days = outside ? 0 : dayBeforeUseDays(rules, tiers, hireDate, date, retireDate);
    const last = steps[steps.length - 1];
    if (!last || last.days !== days) steps.push({ from: date, days });
  }
  return steps;
}

/**
 * on 날짜에 쓸 수 있는, 그 해의 연가 일수(자동 계산).
 * - 'day-before-use'(국가): 재직기간은 사용 직전일 기준이라 on 당일에 구간이 바뀌면 바뀐 일수를 쓴다.
 * - 'year-start'(지방 일반직 — 기준일을 원문으로 확인하지 못했다): 그해 처음 연가가 생기는 날(보통 1월 1일, 임용한
 *   해는 재직 1개월이 되는 날)의 일수를 그해 내내 쓴다. 그 뒤 구간이 바뀌는 날은 숫자 없이 pendingGrantChange 로만 알린다.
 * - 임용한 해와 정년퇴직하는 해에는 근무 개월 수만큼만(반올림) 부여된다.
 * - 가산(유사경력 3일, 성실근무 1~2일)·저축연가·공제는 반영하지 않는다.
 */
export function annualLeaveDays(
  rules: LeaveRulesLike,
  hireDate: Ymd,
  on: Ymd,
  retireDate?: Ymd,
): number {
  if (!isAvailable(rules.annual)) return 0;
  if (on < hireDate) return 0;
  if (retireDate !== undefined && on > retireDate) return 0;
  const { tiers } = rules.annual;
  if (rules.annual.tenureBasis === 'year-start') {
    const steps = dayBeforeUseTimeline(rules, tiers, hireDate, yearOf(on), retireDate);
    const first = steps.find((s) => s.days > 0);
    return first && on >= first.from ? first.days : 0;
  }
  return dayBeforeUseDays(rules, tiers, hireDate, on, retireDate);
}

/** 자동 계산의 근거(#47): 연가 화면이 '이렇게 셌어요'로 보이는 값. annualLeaveDays 와 같은 셈을 나눠 보인다 */
export interface LeaveBasis {
  /** 재직기간을 센 날(사용 직전일 기준이면 on, 연초 재직기간 직종이면 그해 처음 연가가 생긴 날) */
  asOf: Ymd;
  tenureBasis: 'day-before-use' | 'year-start';
  /** 연가 재직기간(개월, 넣은 임용 전 군 복무 크레딧 포함) */
  tenureMonths: number;
  /** 임용 전 군 복무를 재직기간에 넣어 셌는지 */
  creditIncluded: boolean;
  /** 재직기간 구간(1개월 미만이면 null) */
  tier: MonthTier | null;
  /** 그 해 실제 근무하는 개월 수(12 미만이면 임용·퇴직하는 해라 비례로 줄였다) */
  workedMonths: number;
  /** 자동 계산한 그 해 연가 일수(annualLeaveDays 와 같다) */
  autoDays: number;
  /** 다음 재직기간 구간과 그 구간에 닿는 날(마지막 구간이면 null). 그날부터 일수가 늘어난다는 뜻은 사용 직전일 기준일 때만 */
  nextTier: { tier: MonthTier; from: Ymd } | null;
}

/**
 * on 날짜의 자동 계산 근거. 연가 일수가 꺼졌거나(준비 중) on 이 재직 기간 밖이면 null.
 * 가산·공제·인정 경력(군 복무 말고)·기관의 조정은 들어 있지 않다 — 화면이 '자동으로 반영하지 않는 것'으로 알린다
 */
export function annualLeaveBasis(
  rules: LeaveRulesLike,
  hireDate: Ymd,
  on: Ymd,
  retireDate?: Ymd,
): LeaveBasis | null {
  if (!isAvailable(rules.annual)) return null;
  if (on < hireDate) return null;
  if (retireDate !== undefined && on > retireDate) return null;
  const { tiers, tenureBasis } = rules.annual;
  const credit = rules.credit ?? null;
  let asOf = on;
  if (tenureBasis === 'year-start') {
    const steps = dayBeforeUseTimeline(rules, tiers, hireDate, yearOf(on), retireDate);
    const first = steps.find((s) => s.days > 0);
    if (first && on >= first.from) asOf = first.from;
  }
  const tenureMonths = leaveTenureMonths(credit, hireDate, asOf);
  const tier =
    tiers.find(
      (t) => tenureMonths >= t.fromMonths && (t.toMonths === null || tenureMonths < t.toMonths),
    ) ?? null;
  const nextIndex = tier
    ? tiers.indexOf(tier) + 1
    : tiers.findIndex((t) => t.fromMonths > tenureMonths);
  const next = nextIndex >= 0 ? tiers[nextIndex] : undefined;
  return {
    asOf,
    tenureBasis,
    tenureMonths,
    creditIncluded: leaveCreditActive(credit, hireDate, asOf),
    tier,
    workedMonths: serviceMonthsInYear(
      hireDate,
      yearOf(on),
      rules.firstYear.minDaysForMonth,
      retireDate,
    ),
    autoDays: annualLeaveDays(rules, hireDate, on, retireDate),
    nextTier: next ? { tier: next, from: leaveReachDate(credit, hireDate, next.fromMonths) } : null,
  };
}

/**
 * 한 해 동안 연가 일수가 바뀌는 시점들(1월 1일 값 포함, 변화가 있을 때만). 연가 일수가 꺼져 있으면 [].
 * 'year-start' 는 처음 0 이 아닌 단계까지만 돌려준다(그 뒤의 변화는 숫자를 모른다 — pendingGrantChange).
 */
export function grantTimeline(
  rules: LeaveRulesLike,
  hireDate: Ymd,
  year: number,
  retireDate?: Ymd,
): GrantStep[] {
  if (!isAvailable(rules.annual)) return [];
  const steps = dayBeforeUseTimeline(rules, rules.annual.tiers, hireDate, year, retireDate);
  if (rules.annual.tenureBasis !== 'year-start') return steps;
  const first = steps.findIndex((s) => s.days > 0);
  return first < 0 ? steps : steps.slice(0, first + 1);
}

/**
 * 'year-start' 직종에서, 그해 처음 일수가 생긴 뒤 재직기간 구간이 바뀌는 날(사용 직전일 기준이라면 일수가 달라졌을 날).
 * 그날부터 일수가 늘어나는지는 원문으로 확인하지 못해 날짜만 돌려준다(숫자 없음).
 * 'day-before-use' 이거나, 연가 일수가 꺼져 있거나, 바뀌는 날이 없으면 null
 */
export function pendingGrantChange(
  rules: LeaveRulesLike,
  hireDate: Ymd,
  year: number,
  retireDate?: Ymd,
): Ymd | null {
  if (!isAvailable(rules.annual) || rules.annual.tenureBasis !== 'year-start') return null;
  const steps = dayBeforeUseTimeline(rules, rules.annual.tiers, hireDate, year, retireDate);
  const first = steps.findIndex((s) => s.days > 0);
  if (first < 0) return null;
  return steps.slice(first + 1).find((s) => s.days > 0)?.from ?? null;
}

export interface LeaveSummary {
  year: number;
  hoursPerDay: number;
  /** 재직기간으로 계산한 오늘 기준 부여 시간 */
  autoHours: number;
  /** 실제 적용하는 부여 시간(직접 수정값 우선) */
  grantedHours: number;
  overridden: boolean;
  /** 연가 일수 규정이 꺼져 있어(준비 중) 자동 부여가 없고, 올해 일수를 아직 직접 넣지 않았는지 */
  needsManualGrant: boolean;
  /** 올해 안에 부여 일수가 늘어나는 다음 시점(자동 계산일 때만) */
  nextChange: { date: Ymd; hours: number } | null;
  /**
   * 'year-start' 직종(지방 일반직)에서 올해 재직기간 구간이 바뀌는 날. 그날부터 일수가 늘어나는지는 원문으로 확인하지
   * 못해 숫자 없이 날짜만 둔다(자동 계산일 때만. 지난 날이어도 올해 안이면 둔다 — 올해 일수에 걸린 일이다)
   */
  pendingChange: { date: Ymd } | null;
  /** 올해 연가에서 쓴 올해 기록(예정 포함). 저축연가에서 쓴 기록(pool 'saved')은 빼고 usedSavedHours 에 센다 */
  usedHours: number;
  /** 그중 오늘 이후 날짜(예정) */
  plannedHours: number;
  /** 저축연가에서 쓴 올해 기록(예정 포함, #33) */
  usedSavedHours: number;
  remainingHours: number;
  /** 사용률 0~1(부여가 0이면 0) */
  rate: number;
  /** 월별 사용 시간(1월~12월). 쉰 것은 쉰 것이라 저축연가에서 쓴 기록도 센다 */
  byMonth: number[];
  /** 오늘까지의 마지막 사용일 */
  lastUseDate: Ymd | null;
  /** 마지막 사용일부터 지난 일수(기록이 한 건도 없으면 null: 모르는 것을 못 쉰 것으로 보지 않는다) */
  daysSinceLastUse: number | null;
  /** 오늘 연가를 쓴 시간 */
  todayHours: number;
}

export function recordsOfYear(records: readonly LeaveRecord[], year: number): LeaveRecord[] {
  const prefix = `${year}-`;
  return records.filter((r) => r.date.startsWith(prefix));
}

export function summarizeLeave(
  rules: LeaveRulesLike,
  hireDate: Ymd,
  leave: LeaveData,
  today: Ymd,
  retireDate?: Ymd,
): LeaveSummary {
  const year = yearOf(today);
  const hoursPerDay = rules.units.hoursPerDay;
  const autoHours = annualLeaveDays(rules, hireDate, today, retireDate) * hoursPerDay;
  const override = leave.grantOverrideHours[String(year)];
  const overridden = typeof override === 'number';
  const grantedHours = overridden ? override : autoHours;

  let nextChange: LeaveSummary['nextChange'] = null;
  let pendingChange: LeaveSummary['pendingChange'] = null;
  if (!overridden) {
    const pending = pendingGrantChange(rules, hireDate, year, retireDate);
    if (pending) pendingChange = { date: pending };
    const upcoming = grantTimeline(rules, hireDate, year, retireDate).find((s) => s.from > today);
    if (upcoming && upcoming.days * hoursPerDay !== autoHours) {
      nextChange = { date: upcoming.from, hours: upcoming.days * hoursPerDay };
    }
  }

  const byMonth = new Array<number>(12).fill(0);
  let usedHours = 0;
  let plannedHours = 0;
  let usedSavedHours = 0;
  let todayHours = 0;
  for (const record of recordsOfYear(leave.records, year)) {
    const month = Number(record.date.slice(5, 7));
    byMonth[month - 1] = addHours(byMonth[month - 1] as number, record.hours);
    if (record.date === today) todayHours = addHours(todayHours, record.hours);
    // 저축연가에서 쓴 기록은 올해 연가(부여 − 사용)에서 빼지 않는다(#33)
    if (record.pool === 'saved') {
      usedSavedHours = addHours(usedSavedHours, record.hours);
      continue;
    }
    usedHours = addHours(usedHours, record.hours);
    if (record.date > today) plannedHours = addHours(plannedHours, record.hours);
  }

  let lastUseDate: Ymd | null = null;
  for (const record of leave.records) {
    if (record.date <= today && (lastUseDate === null || record.date > lastUseDate)) {
      lastUseDate = record.date;
    }
  }

  return {
    year,
    hoursPerDay,
    autoHours,
    grantedHours,
    overridden,
    needsManualGrant: !overridden && !isAvailable(rules.annual),
    nextChange,
    pendingChange,
    usedHours,
    plannedHours,
    usedSavedHours,
    remainingHours: addHours(grantedHours, -usedHours),
    rate: grantedHours > 0 ? usedHours / grantedHours : 0,
    byMonth,
    lastUseDate,
    daysSinceLastUse: lastUseDate === null ? null : Math.max(0, diffDays(lastUseDate, today)),
    todayHours,
  };
}

/** 하루의 연가 모양: 'full'(하루 이상), 'am'·'pm'(반일 기록 하나), 'hours'(그 밖의 시간 연가), 없으면 null */
export type DayLeave = 'full' | 'am' | 'pm' | 'hours' | null;

/**
 * 같은 날의 연가 기록들을 한 가지 모양으로 본다(홈의 오늘 연가·업적 달력이 같은 판정을 쓴다).
 * 하루 합계가 hoursPerDay 이상이면 'full', 기록이 하나뿐이고 오전·오후 반일이면 그것,
 * 그 밖에 시간이 있으면 'hours'.
 */
export function dayLeaveKind(
  records: readonly Pick<LeaveRecord, 'kind' | 'hours'>[],
  hoursPerDay: number,
): DayLeave {
  const hours = records.reduce((sum, r) => addHours(sum, r.hours), 0);
  if (hours <= 0) return null;
  if (hours >= hoursPerDay) return 'full';
  const only = records.length === 1 ? records[0] : undefined;
  if (only && (only.kind === 'am' || only.kind === 'pm')) return only.kind;
  return 'hours';
}

/** 96 → '12일', 100 → '12일 4시간', 4 → '4시간', 0 → '0일', -10 → '-1일 2시간' */
export function formatLeaveHours(hours: number, hoursPerDay = 8): string {
  return formatDuration(hours, hoursPerDay);
}

export function kindLabel(kind: LeaveKind, hours: number): string {
  switch (kind) {
    case 'day':
      return '1일';
    case 'am':
      return '오전 반일';
    case 'pm':
      return '오후 반일';
    case 'late':
      return `지각 ${formatDuration(hours, 24)}`;
    case 'early':
      return `조퇴 ${formatDuration(hours, 24)}`;
    case 'out':
      return `외출 ${formatDuration(hours, 24)}`;
    default:
      return formatDuration(hours, 24);
  }
}

export function hoursOfKind(
  rules: Pick<LeaveRulesLike, 'units'>,
  kind: LeaveKind,
  hours: number,
): number {
  if (kind === 'day') return rules.units.hoursPerDay;
  // 반일 단위를 확인하지 못한 직종(halfDayHours null)은 새 반일 기록을 만들지 않는다(0 → checkNewLeave 가 막는다)
  if (kind === 'am' || kind === 'pm') return rules.units.halfDayHours ?? 0;
  return hours;
}

/** 반일 연가 단위를 확인하지 못한 직종에서 반일을 넣으려 할 때 */
export const HALF_DAY_PENDING_MESSAGE = '반일 연가는 준비 중이에요. 시간 연가로 적어 주세요.';

export interface NewLeave {
  date: Ymd;
  kind: LeaveKind;
  /** kind가 'hours'일 때만 쓰인다 */
  hours: number;
}

/** 새 기록을 넣을 수 있는지 검사한다. 문제가 없으면 null, 있으면 이유 */
export function checkNewLeave(
  rules: Pick<LeaveRulesLike, 'units'>,
  cal: Calendar,
  records: readonly LeaveRecord[],
  hireDate: Ymd,
  entry: NewLeave,
): string | null {
  const perDay = rules.units.hoursPerDay;
  if ((entry.kind === 'am' || entry.kind === 'pm') && rules.units.halfDayHours === null)
    return HALF_DAY_PENDING_MESSAGE;
  const hours = hoursOfKind(rules, entry.kind, entry.hours);
  if (!isMinuteHours(hours) || hours < 1 / 60 || hours > perDay) {
    return `시간 연가는 1분부터 ${perDay}시간까지 넣을 수 있어요.`;
  }
  if (entry.date < hireDate) return '임용일보다 앞선 날짜예요.';
  if (!cal.isWorkday(entry.date)) {
    const name = cal.holidayName(entry.date);
    return name
      ? `이날은 공휴일(${name})이라 연가를 쓰지 않아도 되는 날이에요.`
      : `이날은 ${weekdayName(entry.date)}요일이라 연가를 쓰지 않아도 되는 날이에요.`;
  }
  const sameDay = records.filter((r) => r.date === entry.date);
  if (['day', 'am', 'pm'].includes(entry.kind) && sameDay.some((r) => r.kind === entry.kind)) {
    return '같은 날에 같은 종류의 연가가 이미 있어요.';
  }
  const used = sameDay.reduce((sum, r) => sum + minutesOf(r.hours), 0);
  if (used + minutesOf(hours) > minutesOf(perDay))
    return `하루에 ${perDay}시간을 넘길 수 없어요. (이미 ${formatDuration(used / 60, 24)} 기록됨)`;
  return null;
}

/** from~to(양끝 포함) 사이의 근무일만 골라낸다(여러 날 연가 입력용) */
export function workdaysInRange(cal: Calendar, from: Ymd, to: Ymd, limit = 62): Ymd[] {
  const out: Ymd[] = [];
  for (let cur = from; cur <= to && out.length < limit; cur = addDays(cur, 1)) {
    if (cal.isWorkday(cur)) out.push(cur);
  }
  return out;
}

/**
 * 다음 재직기간 연가를 미리 쓸 수 있는 최대 일수(복무규정 제16조제6항, 교원은 교원휴가 예규 제5조제6항).
 * 준비 중인 직종은 null.
 */
export function advanceLimitDays(
  rules: Pick<LeaveRulesLike, 'advance' | 'credit'>,
  hireDate: Ymd,
  on: Ymd,
): number | null {
  if (!isAvailable(rules.advance)) return null;
  return tierDays(rules.advance.tiers, leaveTenureMonths(rules.credit ?? null, hireDate, on));
}
