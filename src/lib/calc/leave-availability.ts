import { addHours, minutesOf } from './duration.ts';
import type { LeaveYearPlan, SavingsEntry } from '../store/schema.ts';

/** 올해의 명시적 배정만 사용 가능량에서 뺀다. 예상 최대 보상은 배정이 아니다. */
export function leaveAvailability(
  remainingHours: number,
  year: number,
  hoursPerDay: number,
  plan: Pick<LeaveYearPlan, 'compDays'> | null,
  savings: readonly Pick<SavingsEntry, 'kind' | 'year' | 'hours'>[],
) {
  const compHours = (plan?.compDays ?? 0) * hoursPerDay;
  const savingHours =
    savings
      .filter((entry) => entry.kind === 'carry' && entry.year === year)
      .reduce((sum, entry) => sum + minutesOf(entry.hours), 0) / 60;
  const availableHours = addHours(addHours(remainingHours, -compHours), -savingHours);
  return { compHours, savingHours, availableHours };
}
