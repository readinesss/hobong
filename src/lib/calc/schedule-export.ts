/**
 * 달력 파일로 내보낼 일정 모으기(#36). 새로 셈하지 않는다 — 화면이 쓰는 것을 그대로 옮긴다.
 * - 월급날: Calendar.payday(토요일·공휴일이면 앞당김, 그 달에 없는 날이면 말일 — 보수규정 제20조)
 * - 정근수당·명절휴가비: bonus.ts 의 diligenceBonus·holidayBonus(정년퇴직일 뒤 기준일은 없다)
 * - 정기승급: 홈 '다가오는 일정'의 승급(milestones.ts)과 그 뒤로 step.ts 의 nextRaiseDate 를 이어 부른 날
 * - 그 밖의 일정(연가·장기재직휴가·승진 요건·정년·기념일): buildMilestones 의 결과 그대로
 *
 * 달력은 남에게 보이거나 달력 회사 서버에 올라갈 수 있다. 그래서 기본으로
 * 금액·호봉·계급 이름·연가 일수·닉네임·직렬을 넣지 않는다(제목은 '월급날'·'정기승급'처럼 일반적인 말).
 * details 를 켜면 홈에 보이는 제목·설명을 그대로, amounts 를 켜면 '봉급표 기준 추정치' 금액을 넣는다.
 * UID 키에는 날짜(또는 달)와 일정 종류만 쓴다 — 계급 이름이 든 일정 id 는 해시로 바꾼다.
 */
import { formatWon } from '../app/format.ts';
import { diligenceBonus, holidayBonus, type BonusEvent } from './bonus.ts';
import type { Calendar, RulesProvider } from './calendar.ts';
import { careerMaxStep, careerOf } from './career-profile.ts';
import {
  addDays,
  addMonthsClamped,
  daysInMonth,
  formatKorean,
  parseYmd,
  type Ymd,
} from './date.ts';
import type { IcsEvent } from './ics.ts';
import type { Milestone, MilestoneProfile } from './milestones.ts';
import { salaryOn } from './salary.ts';
import { nextRaiseDate, stepOn } from './step.ts';
import { isAvailable } from '../rules/types.ts';

export type ScheduleGroup =
  'payday' | 'bonus' | 'step' | 'leave' | 'promotion' | 'retire' | 'career';

export interface ScheduleGroupInfo {
  id: ScheduleGroup;
  label: string;
  /** 무엇이 드는지 */
  hint: string;
  /** 처음에 고른 상태인지 */
  defaultOn: boolean;
}

/** 고를 수 있는 묶음(화면 순서) */
export const SCHEDULE_GROUPS: readonly ScheduleGroupInfo[] = [
  { id: 'payday', label: '월급날', hint: '주말·공휴일이면 앞당긴 날', defaultOn: true },
  {
    id: 'bonus',
    label: '수당 지급일',
    hint: '정근수당·명절휴가비 기준일, 지급률 오르는 날',
    defaultOn: true,
  },
  { id: 'step', label: '정기승급', hint: '호봉이 오르는 날', defaultOn: true },
  { id: 'leave', label: '연가', hint: '연가 일수가 늘어나는 날, 장기재직휴가', defaultOn: true },
  { id: 'retire', label: '정년', hint: '정년퇴직일과 남은 날 알림', defaultOn: true },
  {
    id: 'promotion',
    label: '승진 요건',
    hint: '승진소요최저연수·근속승진·대우공무원',
    defaultOn: false,
  },
  { id: 'career', label: '기념일', hint: '임용 N주년·N일째, 시보 해제', defaultOn: false },
];

export type ScheduleRange = '1y' | '2y' | 'retire';

/**
 * 기간의 마지막 날(포함). 앞으로 1년이면 오늘부터 1년 뒤의 전날. 정년퇴직일을 넘지 않는다.
 * '정년까지'인데 정년을 계산하지 않는 직종이면 null(고를 수 없다)
 */
export function scheduleRangeEnd(
  today: Ymd,
  range: ScheduleRange,
  retireDate: Ymd | null,
): Ymd | null {
  if (range === 'retire') return retireDate;
  const end = addDays(addMonthsClamped(today, range === '1y' ? 12 : 24), -1);
  return retireDate !== null && retireDate < end ? retireDate : end;
}

export interface ScheduleItem extends IcsEvent {
  group: ScheduleGroup;
}

export interface ScheduleInput {
  rules: RulesProvider;
  cal: Calendar;
  profile: MilestoneProfile;
  /** 설정의 월급날(1~31) */
  payday: number;
  today: Ymd;
  /** 기간의 마지막 날(포함) */
  end: Ymd;
  retireDate: Ymd | null;
  /** 홈과 같은 일정 목록(buildMilestones) */
  milestones: readonly Milestone[];
  /** 홈에 보이는 제목·설명을 그대로(호봉·계급·연가 일수가 들어간다) */
  details: boolean;
  /** 금액(봉급표 기준 추정치)을 넣는지. 금액 가리기가 켜져 있으면 부르는 쪽이 false 로 준다 */
  amounts: boolean;
}

const ESTIMATE = '봉급표 기준 추정치예요. 수당·세금·기여금이 빠져 있어 실제로 받는 돈과 달라요.';
const FOOTER = '호봉에서 규정과 입력한 값으로 어림한 날짜예요.';
const NO_HOLIDAYS = '(공휴일 미반영)';

function para(...parts: (string | null | false | undefined)[]): string {
  return parts.filter((p): p is string => !!p).join('\n');
}

/** 계급 이름이 든 일정 id 를 UID 에 쓰지 않으려고 짧은 해시로 바꾼다(FNV-1a 32비트) */
function hashKey(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

function ym(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

function monthsBetween(from: Ymd, to: Ymd): { y: number; m: number }[] {
  const a = parseYmd(from);
  const b = parseYmd(to);
  const out: { y: number; m: number }[] = [];
  for (let i = a.y * 12 + a.m - 1; i <= b.y * 12 + b.m - 1; i += 1)
    out.push({ y: Math.floor(i / 12), m: (i % 12) + 1 });
  return out;
}

function inRange(input: ScheduleInput, date: Ymd): boolean {
  return (
    date >= input.today &&
    date <= input.end &&
    date >= input.profile.hireDate &&
    (input.retireDate === null || date <= input.retireDate)
  );
}

function paydays(input: ScheduleInput): ScheduleItem[] {
  const out: ScheduleItem[] = [];
  for (const { y, m } of monthsBetween(input.today, input.end)) {
    const date = input.cal.payday(y, m, input.payday);
    if (!inRange(input, date)) continue;
    const known = input.cal.hasHolidayData(y);
    const nominal = Math.min(input.payday, daysInMonth(y, m));
    const moved = parseYmd(date).d !== nominal;
    const salary = input.amounts ? salaryOn(input.rules, input.profile, date) : null;
    out.push({
      group: 'payday',
      key: `payday-${ym(y, m)}`,
      date,
      summary: `월급날${known ? '' : NO_HOLIDAYS}`,
      description: para(
        `${m}월 보수 지급일이에요.${moved ? ` 원래 ${m}월 ${nominal}일이 토요일이나 공휴일이라 앞당긴 날이에요.` : ''}`,
        !known &&
          `${y}년 공휴일이 아직 반영되지 않아 주말만 앞당겼어요. 공휴일과 겹치면 더 당겨질 수 있어요.`,
        salary && `월 봉급 ${formatWon(salary.amount)}. ${ESTIMATE}`,
        FOOTER,
      ),
    });
  }
  return out;
}

function bonusAmount(input: ScheduleInput, event: BonusEvent): string | null {
  return input.amounts ? `${formatWon(event.amount)}. ${ESTIMATE}` : null;
}

function bonuses(input: ScheduleInput): ScheduleItem[] {
  const out: ScheduleItem[] = [];
  const until = input.retireDate ?? undefined;
  const fromYear = parseYmd(input.today).y;
  const toYear = parseYmd(input.end).y;
  for (let y = fromYear; y <= toYear; y += 1) {
    const career = careerOf(input.rules, input.profile, y);
    const d = career.allowances.diligence;
    for (const month of isAvailable(d) ? d.payMonths : []) {
      const event = diligenceBonus(
        input.rules,
        input.cal,
        input.profile,
        input.payday,
        y,
        month,
        until,
      );
      if (!event || !inRange(input, event.date)) continue;
      out.push({
        group: 'bonus',
        key: `diligence-${ym(y, month)}`,
        date: event.date,
        summary: `정근수당${event.holidaysKnown ? '' : NO_HOLIDAYS}`,
        description: para(
          `${month}월 보수 지급일에 정근수당을 함께 받아요.`,
          input.details &&
            `지급률 ${Math.round(event.rate * 100)}%${event.proration ? `(근무 ${event.proration.months}개월분)` : ''}.`,
          !event.holidaysKnown &&
            `${y}년 공휴일이 아직 반영되지 않아 주말만 앞당겼어요. 공휴일과 겹치면 더 당겨질 수 있어요.`,
          bonusAmount(input, event),
          FOOTER,
        ),
      });
    }
    const rule = career.allowances.holidayBonus;
    const tags = isAvailable(rule) ? rule.basisTags : [];
    // 명절 날짜는 공휴일 자료에서 읽는다 — 자료가 없는 해는 넣지 않는다(화면의 '다가오는 보너스'와 같다)
    for (const day of input.cal.holidaysOf(y)) {
      if (!day.tag || !tags.includes(day.tag)) continue;
      const event = holidayBonus(input.rules, input.profile, day.date, day.name, until);
      if (!event || !inRange(input, event.date)) continue;
      out.push({
        group: 'bonus',
        key: `holiday-bonus-${y}-${day.tag}`,
        date: event.date,
        summary: `명절휴가비 기준일(${day.name})`,
        description: para(
          `명절휴가비는 ${event.dateNote}에 받아요. 이 날은 지급 기준일(${day.name} 당일)이고, 실제로 받는 날은 기관마다 달라요.`,
          bonusAmount(input, event),
          FOOTER,
        ),
      });
    }
  }
  return out;
}

function stepRaises(input: ScheduleInput): ScheduleItem[] {
  const first = input.milestones.find((m) => m.id.startsWith('step-') && inRange(input, m.date));
  if (!first) return [];
  const c = careerOf(input.rules, input.profile, parseYmd(input.today).y);
  const maxStep = careerMaxStep(c);
  const generic = (date: Ymd, to: number | null): ScheduleItem => ({
    group: 'step',
    key: `step-${date}`,
    date,
    summary: input.details && to !== null ? `정기승급 ${to}호봉` : '정기승급',
    description: para(
      input.details && to !== null
        ? `${to - 1}호봉에서 ${to}호봉으로 올라요.`
        : '호봉이 한 호봉 오르는 날이에요.',
      '승급기간마다 오른다고 본 날이라 휴직·승급 제한·승진이 있으면 달라질 수 있어요.',
      FOOTER,
    ),
  });
  // 정기승급을 계산하지 않는 직종: 내 정보에 넣은 다음 승급일 하나만(홈과 같다)
  if (!isAvailable(c.stepRaise) || maxStep === null) {
    return [
      {
        group: 'step',
        key: `step-${first.date}`,
        date: first.date,
        summary: '다음 승급일(입력한 날)',
        description: para(first.detail, FOOTER),
      },
    ];
  }
  const period = c.stepRaise.periodMonths;
  const out: ScheduleItem[] = [];
  for (let date: Ymd | null = first.date; date !== null && inRange(input, date);) {
    out.push(generic(date, stepOn(input.profile, date, maxStep, period)));
    date = nextRaiseDate(input.profile, date, maxStep, period);
  }
  return out;
}

/** 일정 id → 묶음(정기승급은 stepRaises 가 따로 맡는다) */
function groupOf(m: Milestone): ScheduleGroup | null {
  if (m.id.startsWith('step-')) return null;
  if (m.id.startsWith('diligence-')) return 'bonus';
  switch (m.kind) {
    case 'pay':
      return 'bonus';
    case 'leave':
      return 'leave';
    case 'promotion':
      return 'promotion';
    case 'retire':
      return 'retire';
    case 'career':
      return 'career';
  }
}

/** 자세히 넣지 않을 때의 제목·설명: 호봉·계급 이름·연가 일수·지급률을 뺀 일반적인 말 */
function plainText(m: Milestone): { summary: string; description: string } {
  const id = m.id;
  if (id === 'probation')
    return { summary: '시보 해제', description: '정규 공무원이 되는 날이에요.' };
  if (id.startsWith('leave-'))
    return {
      summary: '연가 일수 늘어나는 날',
      description: '재직기간이 늘어 한 해 연가 일수가 늘어나요.',
    };
  if (id.startsWith('long-leave-'))
    return {
      summary: '장기재직휴가',
      description:
        '재직기간에 따라 장기재직휴가를 쓸 수 있게 되는 날이에요. 쓸 수 있는 기한이 있어요.',
    };
  if (id.startsWith('diligence-'))
    return {
      summary: '정근수당 지급률 오르는 날',
      description: '근무연수에 따라 정근수당 지급률이 올라요(다음 1·7월 지급분부터).',
    };
  if (id.startsWith('min-service-'))
    return {
      summary: '승진소요최저연수 충족',
      description: '승진 심사 대상이 될 수 있는 최소 기간을 채워요.',
    };
  if (id.startsWith('senior-'))
    return {
      summary: '대우공무원 요건',
      description: '대우공무원으로 선발될 수 있는 근무 기간을 채워요(근무실적 요건 별도).',
    };
  if (id.startsWith('long-service-'))
    return {
      summary: '근속승진 요건',
      description: '근속승진 기간을 채워요(명부 등재 등 요건 별도).',
    };
  if (id === 'retire')
    return {
      summary: m.title,
      description:
        m.title === '정년퇴직'
          ? '정년퇴직일이에요. 긴 길의 끝이에요.'
          : '계급정년으로 퇴직하는 날이에요. 승진하면 달라져요.',
    };
  // 기념일·반환점·정년까지 남은 날: 제목·설명에 개인정보가 없다
  return { summary: m.title, description: m.detail };
}

/** UID 키: 계급 이름이 들 수 있는 id 는 해시로 */
function milestoneKey(m: Milestone, group: ScheduleGroup): string {
  return /^(?:min-service|senior|long-service)-/.test(m.id)
    ? `${group}-${hashKey(m.id)}`
    : `m-${m.id}`;
}

function fromMilestones(input: ScheduleInput): ScheduleItem[] {
  const out: ScheduleItem[] = [];
  for (const m of input.milestones) {
    const group = groupOf(m);
    if (group === null || !inRange(input, m.date)) continue;
    const text = input.details ? { summary: m.title, description: m.detail } : plainText(m);
    out.push({
      group,
      key: milestoneKey(m, group),
      date: m.date,
      summary: text.summary,
      description: para(text.description, FOOTER),
    });
  }
  return out;
}

/**
 * 기간 안의 모든 묶음 일정(날짜순). 화면은 고른 묶음만 거른다.
 * 같은 날 같은 묶음이 겹치면(정근수당 지급일 = 월급날) 따로 둔다 — 달력에서 따로 지울 수 있게.
 */
export function collectSchedule(input: ScheduleInput): ScheduleItem[] {
  if (input.end < input.today) return [];
  const order = new Map(SCHEDULE_GROUPS.map((g, i) => [g.id, i]));
  return [
    ...paydays(input),
    ...bonuses(input),
    ...stepRaises(input),
    ...fromMilestones(input),
  ].sort((a, b) =>
    a.date < b.date
      ? -1
      : a.date > b.date
        ? 1
        : (order.get(a.group) ?? 0) - (order.get(b.group) ?? 0) || (a.key < b.key ? -1 : 1),
  );
}

/** 기간 안내 문구: '2026년 11월 28일(토)부터 2027년 11월 27일(토)까지' */
export function rangeText(today: Ymd, end: Ymd): string {
  return `${formatKorean(today)}부터 ${formatKorean(end)}까지`;
}
