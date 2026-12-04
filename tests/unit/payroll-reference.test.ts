import { describe, expect, it } from 'vitest';
import {
  technologyCeiling,
  insuranceReference,
  compareActual,
  emptyStatement,
} from '../../src/lib/store/payroll.ts';

describe('보수 참고 계산', () => {
  it('일반직 9개 계급과 자격별 상한, 미확인과 미해당을 분리한다', () => {
    for (let rank = 1; rank <= 9; rank += 1) {
      expect(technologyCeiling(rank, 'yes', 'engineer')).toEqual({
        base: rank <= 5 ? 50000 : rank <= 7 ? 30000 : 20000,
        addition: 30000,
      });
    }
    expect(technologyCeiling(9, 'unknown', 'engineer')).toEqual({ base: null, addition: null });
    expect(technologyCeiling(9, 'no', 'engineer')).toEqual({ base: 0, addition: 0 });
    expect(technologyCeiling(9, 'yes', 'professional').addition).toBe(50000);
    expect(technologyCeiling(9, 'yes', 'masterEngineer').addition).toBe(30000);
    expect(technologyCeiling(9, 'yes', 'industrial').addition).toBe(20000);
    expect(technologyCeiling(9, 'yes', 'none').addition).toBe(0);
    expect(technologyCeiling(9, 'yes', 'unknown').addition).toBeNull();
  });
  it('공제 기준을 분리하고 연도를 벗어난 계산을 거부한다', () => {
    expect(insuranceReference(2026, 2000000, 3000000)).toEqual({
      pension: 180000,
      health: 107850,
      care: 14172,
    });
    expect(insuranceReference(2026, null, 3000000).pension).toBeNull();
    expect(insuranceReference(2027, 2000000, 3000000)).toEqual({
      pension: null,
      health: null,
      care: null,
    });
  });
  it('확인된 실제 두 명세만 비교한다', () => {
    const a = {
      ...emptyStatement('2026-01'),
      complete: true,
      rows: [
        { side: 'pay' as const, name: '가상급여', amount: 1000000, basis: '' },
        { side: 'deduction' as const, name: '가상공제', amount: 100000, basis: '' },
      ],
    };
    const b = { ...a, month: '2026-02', rows: [{ ...a.rows[0]!, amount: 1100000 }, a.rows[1]!] };
    expect(compareActual(a, b)).toEqual({ gross: 100000, deduction: 0, net: 100000 });
    expect(compareActual(a, { ...b, kind: 'estimate' })).toBeNull();
    expect(compareActual(a, { ...b, complete: false })).toBeNull();
    expect(compareActual(a, a)).toBeNull();
  });
});
