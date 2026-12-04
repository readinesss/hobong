import { describe, expect, it } from 'vitest';
import { annualLeaveDays } from '../../src/lib/calc/annual-leave-reference.ts';

describe('통상근로자 연차 발생량 참고', () => {
  it('연간 부여와 근속 가산 및 상한을 구별한다', () => {
    expect(annualLeaveDays(true, 1, 'annual', undefined)).toBe(15);
    expect(annualLeaveDays(true, 2, 'annual', undefined)).toBe(15);
    expect(annualLeaveDays(true, 3, 'annual', undefined)).toBe(16);
    expect(annualLeaveDays(true, 21, 'annual', undefined)).toBe(25);
    expect(annualLeaveDays(true, 40, 'annual', undefined)).toBe(25);
  });

  it('개근월 발생량을 연간 부여와 합산하지 않는다', () => {
    expect(annualLeaveDays(true, 0, 'monthly', 11)).toBe(11);
    expect(annualLeaveDays(true, 0, 'monthly', 12)).toBeNull();
    expect(annualLeaveDays(true, 1, 'monthly', 12)).toBe(12);
    expect(annualLeaveDays(true, 1, 'monthly', 0)).toBe(0);
  });

  it('미확인 또는 지원하지 않는 입력을 계산하지 않는다', () => {
    expect(annualLeaveDays(false, 3, 'annual', undefined)).toBeNull();
    expect(annualLeaveDays(true, 0, 'annual', undefined)).toBeNull();
    expect(annualLeaveDays(true, undefined, 'monthly', 3)).toBeNull();
    expect(annualLeaveDays(true, 1, 'monthly', undefined)).toBeNull();
  });
});
