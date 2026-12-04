/**
 * 근로기준법 제60조제1·2·4항. 통상근로자의 발생량 참고 계산.
 * https://www.law.go.kr/lsLinkProc.do?joNo=006000000&lsNm=근로기준법&mode=10
 * 날짜별 발생·소멸·회계연도 및 실제 잔액은 계산하지 않는다.
 */
export function annualLeaveDays(
  confirmed: boolean,
  completedYears: number | undefined,
  attendance: 'annual' | 'monthly',
  eligibleMonths: number | undefined,
): number | null {
  if (!confirmed) return null;
  if (completedYears === undefined || !Number.isInteger(completedYears)) return null;
  if (completedYears < 0 || completedYears > 100) return null;
  if (attendance === 'annual') {
    if (completedYears < 1) return null;
    return Math.min(25, 15 + Math.floor((completedYears - 1) / 2));
  }
  if (attendance !== 'monthly' || eligibleMonths === undefined) return null;
  if (!Number.isInteger(eligibleMonths) || eligibleMonths < 0) return null;
  return eligibleMonths <= (completedYears === 0 ? 11 : 12) ? eligibleMonths : null;
}

/**
 * 시행령 제9조 별표2 제4호: 단시간 연차의 1회 발생분을 시간으로 환산한다.
 * https://1350.moel.go.kr/rtmview.do?id=1000000868
 * 4주 평균 주 소정근로시간이 일정한 경우. 발생분마다 1시간 미만 올림.
 */
export function partTimeLeaveHours(
  days: number | null,
  workerMinutes: number | undefined,
  ordinaryMinutes: number | undefined,
  monthly: boolean,
): number | null {
  if (days === null || !Number.isInteger(days) || days < 0 || days > 25) return null;
  if (workerMinutes === undefined || ordinaryMinutes === undefined) return null;
  if (!Number.isInteger(workerMinutes) || !Number.isInteger(ordinaryMinutes)) return null;
  if (workerMinutes < 900 || ordinaryMinutes > 2400 || workerMinutes >= ordinaryMinutes)
    return null;
  if (monthly) return days * Math.ceil((workerMinutes * 8) / ordinaryMinutes);
  return Math.ceil((days * workerMinutes * 8) / ordinaryMinutes);
}
