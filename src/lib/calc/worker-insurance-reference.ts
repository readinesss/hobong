/**
 * 2026 일반 근로자 본인부담 참고 산식. 가입 여부·공단 확정 산정기준은 사용자가 확인한다.
 * 국민연금공단: https://www.nps.or.kr/pnsinfo/ntpsklg/getOHAF0016M0.do
 * 건강보험공단: https://edi.nhis.or.kr/portal/images/popup/20251204_pop01longdesc.html
 * 고용노동부: https://moel.go.kr/info/astmgmt/employ/employList.do
 * 고용산재보험료징수법 제13조: https://www.law.go.kr/lsInfoP.do?lsiSeq=285369
 * 확인 2026-12-04. 원 단위 반올림 참고, 실제 절사·지원·정산과 다를 수 있다.
 */
export interface WorkerInsuranceInput {
  confirmed: boolean;
  year: number | undefined;
  pensionBase: number | undefined;
  healthBase: number | undefined;
  employmentBase: number | undefined;
  gross: number | undefined;
  otherDeductions: number | undefined;
}
function amount(value: number | undefined): value is number {
  return value !== undefined && Number.isSafeInteger(value) && value >= 0 && value <= 1_000_000_000;
}
export function workerInsuranceReference(input: WorkerInsuranceInput) {
  const supported = input.confirmed && input.year === 2026;
  const rate = (base: number | undefined, percent: number) =>
    supported && amount(base) ? Math.round(base * percent) : null;
  const pension = rate(input.pensionBase, 0.0475);
  const health = rate(input.healthBase, 0.03595);
  const care = rate(input.healthBase, 0.004724);
  const employment = rate(input.employmentBase, 0.009);
  const accident = supported ? 0 : null;
  const total =
    pension !== null && health !== null && care !== null && employment !== null && accident !== null
      ? pension + health + care + employment + accident
      : null;
  const net =
    total !== null && amount(input.gross) && amount(input.otherDeductions)
      ? input.gross - total - input.otherDeductions
      : null;
  return { pension, health, care, employment, accident, total, net };
}
