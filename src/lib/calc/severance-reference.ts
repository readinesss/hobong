/**
 * 근로자퇴직급여 보장법 제4조·제8조, 근로기준법 제2조제2항.
 * 고용노동부 퇴직금 계산 안내(2026-12-04 확인):
 * https://1350.moel.go.kr/home/hp/retirementpaycal/retirementpaycal.jsp
 * 확인된 산정용 일평균임금·일통상임금 및 재직일수만 사용. DC형 제외.
 */
export function severanceReference(
  confirmed: boolean,
  serviceDays: number | undefined,
  averageDaily: number | undefined,
  ordinaryDaily: number | undefined,
): number | null {
  if (
    !confirmed ||
    serviceDays === undefined ||
    averageDaily === undefined ||
    ordinaryDaily === undefined
  )
    return null;
  if (!Number.isSafeInteger(serviceDays) || serviceDays < 365 || serviceDays > 36600) return null;
  if (
    !Number.isFinite(averageDaily) ||
    !Number.isFinite(ordinaryDaily) ||
    averageDaily < 0 ||
    ordinaryDaily < 0 ||
    averageDaily > 100000000 ||
    ordinaryDaily > 100000000
  )
    return null;
  const basis = Math.max(averageDaily, ordinaryDaily);
  return basis > 0 ? Math.round((basis * 30 * serviceDays) / 365) : null;
}
