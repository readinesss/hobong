/**
 * 근로기준법 제60조제1·2·4항. 통상근로자의 발생량 참고 계산.
 * https://www.law.go.kr/lsLinkProc.do?joNo=006000000&lsNm=근로기준법&mode=10
 * 날짜별 발생·소멸·회계연도·단시간 환산 및 실제 잔액은 계산하지 않는다.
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
