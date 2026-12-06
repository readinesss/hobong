/**
 * 남은 연가 소진 페이스(#57) — 순수 함수. '주 1일씩 쓰면 12월 18일에 다 써요'.
 *
 * - 남은 올해 연가(부여 − 올해 연가에서 쓴 시간. 예정 기록은 이미 빠져 있다)의 하루 단위 몫을, 내일부터 마감일
 *   (12월 31일, 그 해 정년퇴직하면 퇴직일)까지의 근무일에 페이스대로 놓아 본다. 근무일은 Calendar(주말·공휴일)를 쓴다.
 * - 이미 연가 기록이 있는 날은 고르지 않는다.
 * - 한 칸(주 1일·주 2일은 월~일 한 주, 월 2일은 1~15일·16일~말일 반달) 안에서는 쉬는 날과 붙은 날
 *   (다음 날이 쉬는 날 → 앞날이 쉬는 날 → 그 밖)부터, 같으면 이른 날부터 고른다. 금요일·월요일, 공휴일 앞뒤가 먼저다.
 * - 8시간 미만 끝자리는 놓지 않는다(extraHours 로 따로 돌려준다).
 * - 연말에 남는 날이 보상·저축에서 어떻게 되는지는 leave-bank 의 yearEndSplit 을 그대로 쓴다(paceYearEnd).
 * - 참고용 계획이다. 아무것도 저장하지 않는다.
 */
import { addDays, dayOfWeek, toEpochDay, yearOf, type Ymd } from './date.ts';
import { yearEndSplit, type YearEndSplit } from './leave-bank.ts';
import { addHours, minutesOf } from './duration.ts';

export type LeavePace = 'week1' | 'week2' | 'month2';
export const LEAVE_PACES: readonly LeavePace[] = ['week1', 'week2', 'month2'];
export const PACE_LABEL: Record<LeavePace, string> = {
  week1: '주 1일',
  week2: '주 2일',
  month2: '월 2일',
};

/** 근무일 판정만 필요하다(Calendar 가 그대로 맞는다) */
export interface WorkdayCalendar {
  isWorkday(date: Ymd): boolean;
  hasHolidayData(year: number): boolean;
}

export interface PaceInput {
  cal: WorkdayCalendar;
  /** 오늘. 계획은 내일부터 */
  today: Ymd;
  /** 마지막 날(포함): 12월 31일, 그 해 퇴직하면 퇴직일 */
  until: Ymd;
  remainingHours: number;
  hoursPerDay: number;
  pace: LeavePace;
  /** 이미 연가 기록이 있는 날(그날은 고르지 않는다) */
  taken: ReadonlySet<Ymd>;
}

export interface PacePlan {
  pace: LeavePace;
  /** 남은 연가 중 하루 단위로 놓을 날 수 */
  days: number;
  /** 하루가 안 되는 끝자리 시간 */
  extraHours: number;
  /** 놓은 날(이른 날부터. days 보다 적을 수 있다) */
  planned: Ymd[];
  /** 다 놓았으면 마지막 날, 아니면 null */
  finishOn: Ymd | null;
  /** 마감일까지 놓지 못한 날 */
  leftDays: number;
  /** 마감일 */
  until: Ymd;
  /** 계획 기간의 공휴일을 반영했는지(그 해 공휴일 데이터가 없으면 주말만 뺐다) */
  holidaysKnown: boolean;
}

/** 칸 하나에서 고를 날 수 */
const PER_SLOT: Record<LeavePace, number> = { week1: 1, week2: 2, month2: 1 };

/** 날짜가 속한 칸의 열쇠: 주(월요일 시작) 또는 반달 */
function slotOf(date: Ymd, pace: LeavePace): string {
  if (pace === 'month2') return `${date.slice(0, 7)}-${Number(date.slice(8, 10)) <= 15 ? 1 : 2}`;
  const monday = toEpochDay(date) - ((dayOfWeek(date) + 6) % 7);
  return String(monday);
}

/** 쉬는 날과 붙은 정도(작을수록 먼저): 다음 날이 쉬는 날 0, 앞날이 쉬는 날 1, 그 밖 2 */
function restRank(cal: WorkdayCalendar, date: Ymd): number {
  if (!cal.isWorkday(addDays(date, 1))) return 0;
  if (!cal.isWorkday(addDays(date, -1))) return 1;
  return 2;
}

export function planLeavePace(input: PaceInput): PacePlan {
  const { cal, today, until, hoursPerDay, pace, taken } = input;
  const remaining = Math.max(0, minutesOf(input.remainingHours));
  const perDay = minutesOf(hoursPerDay);
  const days = Math.floor(remaining / perDay);
  const extraHours = (remaining % perDay) / 60;
  const from = addDays(today, 1);

  // 칸마다 후보를 모은다(날짜 순서로 지나가므로 칸도 날짜 순서다)
  const slots = new Map<string, Ymd[]>();
  const years = new Set<number>();
  for (let cur = from; cur <= until; cur = addDays(cur, 1)) {
    years.add(yearOf(cur));
    if (!cal.isWorkday(cur) || taken.has(cur)) continue;
    const key = slotOf(cur, pace);
    const list = slots.get(key);
    if (list) list.push(cur);
    else slots.set(key, [cur]);
  }

  const planned: Ymd[] = [];
  for (const candidates of slots.values()) {
    if (planned.length >= days) break;
    const picks = [...candidates]
      .sort((a, b) => restRank(cal, a) - restRank(cal, b) || (a < b ? -1 : 1))
      .slice(0, Math.min(PER_SLOT[pace], days - planned.length))
      .sort();
    for (const d of picks) if (planned.length < days) planned.push(d);
  }

  const done = planned.length === days;
  return {
    pace,
    days,
    extraHours,
    planned,
    finishOn: done && days > 0 ? (planned[planned.length - 1] as Ymd) : null,
    leftDays: days - planned.length,
    until,
    holidaysKnown: [...years].every((y) => cal.hasHolidayData(y)),
  };
}

export interface PaceYearEndInput {
  plan: PacePlan;
  grantedHours: number;
  /** 지금까지 올해 연가에서 쓴 시간(예정 포함, 저축연가 기록 제외) */
  usedHours: number;
  hoursPerDay: number;
  /** 넣어 둔 그 해 연가 정리 값(보상하지 않는 일수·기관 보상 한도). 없으면 모름 */
  unpaidDays: number | null;
  capDays: number | null;
  /** 연가보상비 규정 상한 일수. 연가보상비가 없는(교원)·준비 중인 직종은 null → 셈하지 않는다 */
  compMaxDays: number | null;
  retiringThisYear: boolean;
  autoCarryUnderDay: boolean | null;
}

/**
 * 이 페이스대로 쓰고 연말에 남는 연가를 연말 정리(보상·저축)로 나눠 본 것. 연가보상비가 없는 직종은 null.
 * 다 쓰는 페이스면 남는 날 0 으로 나온다.
 */
export function paceYearEnd(i: PaceYearEndInput): YearEndSplit | null {
  if (i.compMaxDays === null) return null;
  return yearEndSplit({
    grantedHours: i.grantedHours,
    usedAnnualHours: addHours(i.usedHours, i.plan.planned.length * i.hoursPerDay),
    hoursPerDay: i.hoursPerDay,
    unpaidDays: i.unpaidDays,
    capDays: i.capDays,
    maxDays: i.compMaxDays,
    retiringThisYear: i.retiringThisYear,
    autoCarryUnderDay: i.autoCarryUnderDay,
  });
}

/** 다 쓸 수 있는 가장 느린 페이스(다른 페이스를 권할 때). 없으면 null */
export function slowestFinishingPace(
  base: Omit<PaceInput, 'pace'>,
  order: readonly LeavePace[] = ['month2', 'week1', 'week2'],
): PacePlan | null {
  for (const pace of order) {
    const plan = planLeavePace({ ...base, pace });
    if (plan.finishOn !== null) return plan;
  }
  return null;
}
