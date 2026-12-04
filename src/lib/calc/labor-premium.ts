/**
 * 근로기준법 제56조 (2026-10-08 시행, 2026-12-04 확인).
 * https://www.law.go.kr/lsLinkCommonInfo.do?chrClsCd=010202&lsJoLnkSeq=1012828203
 * 적용 여부 및 통상임금은 사용자가 확인한다. 실제 임금 원장에는 쓰지 않는다.
 */
export interface PremiumInput {
  applicable: boolean;
  hourly: number | undefined;
  overtime: number | undefined;
  night: number | undefined;
  holiday: number | undefined;
  holidayExcess: number | undefined;
}

export function laborPremium(input: PremiumInput): number | null {
  const { applicable, hourly, overtime, night, holiday, holidayExcess } = input;
  if (!applicable || hourly === undefined || !Number.isSafeInteger(hourly)) return null;
  if (hourly <= 0 || hourly > 1000000000) return null;
  if (
    overtime === undefined ||
    night === undefined ||
    holiday === undefined ||
    holidayExcess === undefined
  )
    return null;
  const minutes = [overtime, night, holiday, holidayExcess];
  if (minutes.some((n) => !Number.isSafeInteger(n) || n < 0 || n > 44640)) return null;
  if (overtime + holiday + holidayExcess > 44640) return null;
  // 휴일의 8시간 기준은 하루별 분류. 야간은 다른 분류와 중첩될 수 있다.
  return Math.round((hourly * (overtime + night + holiday + 2 * holidayExcess)) / 120);
}
