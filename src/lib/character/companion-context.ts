import { isValidYmd, diffDays } from '../calc/date.ts';
import type { WorkRecord } from './life.ts';
import type { PlayStyle } from './play-style.ts';
import type { IdleAction } from './nest.ts';
import { nextRegularPayday } from './work-period.ts';

export type CompanionEvent =
  | 'retired'
  | 'contractEnd'
  | 'raise'
  | 'promotion'
  | 'anniversary'
  | 'firstDay'
  | 'leave'
  | 'payday'
  | 'recordedPay'
  | 'contractSoon';
export interface CompanionContext {
  retired?: boolean;
  contractEnd?: boolean;
  raise?: boolean;
  promotion?: boolean;
  anniversary?: boolean;
  firstDay?: boolean;
  leave?: boolean;
  payday?: boolean;
  recordedPay?: boolean;
  contractSoon?: boolean;
}

const LINES: Record<CompanionEvent, [string, string]> = {
  retired: [
    '새로운 일상의 계획을 함께 찾아요.',
    '오랫동안 함께 걸었어요. 이제도 우리 이야기는 계속돼요.',
  ],
  contractEnd: [
    '일터의 한 장을 정리할 날이에요. 다음 이야기도 함께 준비해요.',
    '함께한 일터의 마지막 장이에요. 수고 많았어요.',
  ],
  raise: [
    '오늘의 승급 기록을 작은 책갈피로 남겨요!',
    '우와, 오늘도 한 걸음 자랐어요! 함께 축하해요.',
  ],
  promotion: ['새로운 역할의 기록을 함께 펼쳐요.', '새 역할의 기록도 우리 이야기의 한 장이에요!'],
  anniversary: [
    '함께 걸어온 일터의 기록을 돌아봐요.',
    '오늘은 일터에서 함께 걸어온 날을 기억해요.',
  ],
  firstDay: [
    '새 일터의 첫 장이에요. 차근차근 알아봐요.',
    '새 일터에서도 곁에 있을게요. 함께 출발해요!',
  ],
  leave: [
    '오늘 기록한 연가에 맞춰 여유를 챙겨요.',
    '오늘은 기록해 둔 연가도 있네요. 잠깐 쉬어 가요!',
  ],
  payday: [
    '오늘은 예정된 급여일이에요. 실제 명세도 확인해요.',
    '달력에 월급날 표시가 있어요! 함께 작은 기쁨을 나눠요.',
  ],
  recordedPay: ['오늘의 지급 기록을 확인했어요.', '오늘의 급여 기록도 우리 추억의 한 장이에요.'],
  contractSoon: [
    '계약 종료 예정일이 가까워요. 다음 일정을 살펴봐요.',
    '일터의 한 장이 마무리될 때가 다가와요. 함께 준비해요.',
  ],
};

export function companionMoment(context: CompanionContext, style?: PlayStyle) {
  const order: CompanionEvent[] = [
    'retired',
    'contractEnd',
    'promotion',
    'raise',
    'anniversary',
    'firstDay',
    'leave',
    'recordedPay',
    'payday',
    'contractSoon',
  ];
  const event = order.find((key) => context[key]);
  if (!event) return null;
  const smile = ['raise', 'promotion', 'anniversary', 'firstDay', 'payday', 'recordedPay'].includes(
    event,
  );
  return { event, line: LINES[event][style?.[2] === 'T' ? 0 : 1], smile };
}

/** Dates and posted ledger records only; never assume a payment actually arrived. */
export function workCompanionContext(work: WorkRecord | null, today: string): CompanionContext {
  if (!work || work.role === 'rest' || !isValidYmd(today)) return {};
  const validStart = isValidYmd(work.start);
  const validEnd = isValidYmd(work.end);
  if (validStart && validEnd && work.start > work.end) return {};
  const remaining = validEnd ? diffDays(today, work.end) : null;
  const active = validStart && work.start <= today && (remaining === null || remaining >= 0);
  return {
    firstDay: validStart && work.start === today,
    contractEnd: active && remaining === 0,
    contractSoon: active && remaining !== null && remaining > 0 && remaining <= 7,
    leave:
      active &&
      work.ledger.some(
        (entry) =>
          entry.day === today && entry.kind === 'leave' && !entry.voided && entry.amount > 0,
      ),
    recordedPay: work.ledger.some(
      (entry) => entry.day === today && entry.kind === 'pay' && !entry.voided && entry.amount > 0,
    ),
    payday: active && nextRegularPayday(work, today)?.date === today,
  };
}

/** Context only changes optional idle motion; the caller retains reduced-motion and visibility guards. */
export function companionEventIdle(event: CompanionEvent, previous: IdleAction | null): IdleAction {
  const action: IdleAction =
    event === 'raise' || event === 'promotion' || event === 'anniversary' || event === 'firstDay'
      ? 'hop'
      : event === 'payday' || event === 'recordedPay'
        ? 'peek'
        : 'sway';
  return action === previous ? (action === 'peek' ? 'sway' : 'peek') : action;
}

/** A welcome based only on saved care dates; absence never reduces growth or creates debt. */
export function companionWelcome(days: readonly string[], today: string): string {
  if (!isValidYmd(today)) return '';
  let last = '';
  for (const day of days) {
    if (isValidYmd(day) && day <= today && day > last) last = day;
  }
  if (!last) return '오늘부터 우리만의 추억을 천천히 만들어 봐요.';
  if (last === today) return '오늘도 함께해서 좋아요. 편하게 쉬어 가요.';
  if (diffDays(last, today) >= 7) return '다시 만나서 반가워요! 우리 이야기는 계속돼요.';
  return '또 만났네요! 오늘은 어떤 이야기를 남길까요?';
}
