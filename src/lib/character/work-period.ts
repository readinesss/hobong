import { diffDays, isValidYmd } from '../calc/date.ts';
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
