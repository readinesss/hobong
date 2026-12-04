/**
 * 근로기준법 제18조·제55조, 시행령 제30조 및 고용노동부 2025-02-06 안내.
 * https://moel.go.kr/news/cardinfo/view.do?bbs_seq=20250200286
 * 4주 전체의 소정근로시간과 비교 통상근로자 소정근로일수가 확인된 경우만.
 */
export interface WeeklyHolidayInput {
  confirmed: boolean;
  scheduledMinutes: number | undefined;
  ordinaryDays: number | undefined;
  hourly: number | undefined;
}

export function weeklyHolidayPay(input: WeeklyHolidayInput): number | null {
  const { confirmed, scheduledMinutes, ordinaryDays, hourly } = input;
  if (!confirmed || scheduledMinutes === undefined || ordinaryDays === undefined) return null;
  if (hourly === undefined || !Number.isSafeInteger(hourly) || hourly < 1) return null;
  if (hourly > 1000000000) return null;
  if (!Number.isInteger(scheduledMinutes) || scheduledMinutes < 3600) return null;
  if (scheduledMinutes > 9600) return null;
  if (!Number.isInteger(ordinaryDays) || ordinaryDays < 1 || ordinaryDays > 28) return null;
  const paidMinutes = scheduledMinutes / ordinaryDays;
  if (paidMinutes > 480) return null;
  return Math.round((paidMinutes * hourly) / 60);
}
