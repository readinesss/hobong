import { describe, expect, it } from 'vitest';
import { workerInsuranceReference } from '../../src/lib/calc/worker-insurance-reference.ts';

const input = {
  confirmed: true,
  year: 2026,
  pensionBase: 2000000,
  healthBase: 2000000,
  employmentBase: 2000000,
  gross: 2000000,
  otherDeductions: 30000,
};
describe('2026 근로자 본인부담 보험료 참고', () => {
  it('확인된 서로 다른 기준과 본인부담률을 적용한다', () => {
    expect(workerInsuranceReference(input)).toEqual({
      pension: 95000,
      health: 71900,
      care: 9448,
      employment: 18000,
      accident: 0,
      total: 194348,
      net: 1775652,
    });
    expect(workerInsuranceReference({ ...input, pensionBase: 1000000 }).pension).toBe(47500);
  });
  it('미확인과 0을 구분하고 미확인 공제가 있으면 실수령을 표시하지 않는다', () => {
    expect(workerInsuranceReference({ ...input, pensionBase: undefined }).total).toBeNull();
    expect(workerInsuranceReference({ ...input, pensionBase: 0 }).pension).toBe(0);
    expect(workerInsuranceReference({ ...input, otherDeductions: undefined }).net).toBeNull();
    expect(workerInsuranceReference({ ...input, year: 2027 }).net).toBeNull();
    expect(workerInsuranceReference({ ...input, confirmed: false }).accident).toBeNull();
    expect(workerInsuranceReference({ ...input, healthBase: -1 }).total).toBeNull();
  });
});
