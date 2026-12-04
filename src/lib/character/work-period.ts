import { addMonthsClamped, diffDays, endOfMonth, isValidYmd, startOfMonth } from '../calc/date.ts';
import type { WorkRecord } from './life.ts';

export function workPeriod(work: Pick<WorkRecord, 'start' | 'end'>, today: string) {
  if (!isValidYmd(today)) return { elapsed: null, remaining: null, progress: null };
  const start = isValidYmd(work.start) ? work.start : null;
  const end = isValidYmd(work.end) ? work.end : null;
  if (start && end && end < start) return { elapsed: null, remaining: null, progress: null };
  const through = end && end < today ? end : today;
  const elapsed = start ? Math.max(0, diffDays(start, through) + 1) : null;
  const remaining = end ? diffDays(today, end) : null;
  const progress =
    start && end && elapsed !== null
      ? Math.floor((elapsed * 100) / (diffDays(start, end) + 1))
      : null;
  return { elapsed, remaining, progress };
}

/** 입력한 월 지급일의 달력상 참고값. 휴일 조정과 퇴직 정산은 별도 확인한다. */
export function nextRegularPayday(work: Pick<WorkRecord, 'payday' | 'start' | 'end'>, today: string) {
  const day = work.payday;
  if (!isValidYmd(today) || day === null || !Number.isInteger(day) || day < 1 || day > 31)
    return null;
  const anchor = isValidYmd(work.start) && work.start > today ? work.start : today;
  const candidate = (month: string) => {
    const last = endOfMonth(month);
    return month.slice(0, 8) + String(Math.min(day, Number(last.slice(8)))).padStart(2, '0');
  };
  let date = candidate(anchor);
  if (date < anchor) date = candidate(addMonthsClamped(startOfMonth(anchor), 1));
  if (!isValidYmd(date) || (isValidYmd(work.end) && date > work.end)) return null;
  return { date, remaining: diffDays(today, date) };
}

/** 월별 실제 입력액만 집계. 미입력은 0원이 아닌 미확인이다. */
export function monthlyRecordedPay(work: WorkRecord, today: string): number | null {
  if (!isValidYmd(today)) return null;
  const entries = work.ledger.filter(
    (entry) =>
      entry.kind === 'pay' &&
      !entry.voided &&
      entry.day >= startOfMonth(today) &&
      entry.day <= today,
  );
  return entries.length ? entries.reduce((sum, entry) => sum + entry.amount, 0) : null;
}
