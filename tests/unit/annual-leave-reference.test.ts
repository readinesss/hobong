import { describe, expect, it } from 'vitest';
import { annualLeaveDays, partTimeLeaveHours } from '../../src/lib/calc/annual-leave-reference.ts';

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

describe('단시간근로자 연차 시간 환산', () => {
  it('비교 근로시간 및 발생분별 시간 올림을 반영한다', () => {
    expect(partTimeLeaveHours(15, 1200, 2400, false)).toBe(60);
    expect(partTimeLeaveHours(15, 900, 2400, false)).toBe(45);
    expect(partTimeLeaveHours(15, 1000, 2400, false)).toBe(50);
    expect(partTimeLeaveHours(1, 1000, 2400, true)).toBe(4);
    expect(partTimeLeaveHours(3, 1000, 2400, true)).toBe(12);
  });

  it('미확인·주 15시간 미만·통상근로시간 이상은 제외한다', () => {
    expect(partTimeLeaveHours(null, 1200, 2400, false)).toBeNull();
    expect(partTimeLeaveHours(15, 899, 2400, false)).toBeNull();
    expect(partTimeLeaveHours(15, 2400, 2400, false)).toBeNull();
    expect(partTimeLeaveHours(15, 1200, undefined, false)).toBeNull();
    expect(partTimeLeaveHours(0, 1200, 2400, false)).toBe(0);
  });
});
