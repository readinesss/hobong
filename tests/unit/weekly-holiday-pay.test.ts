import { describe, expect, it } from 'vitest';
import { weeklyHolidayPay } from '../../src/lib/calc/weekly-holiday-pay.ts';

describe('주휴수당 참고 계산', () => {
  const input = { confirmed: true, scheduledMinutes: 4800, ordinaryDays: 20, hourly: 12000 };

  it('주 20시간과 40시간의 1회 주휴를 계산한다', () => {
    expect(weeklyHolidayPay(input)).toBe(48000);
    expect(weeklyHolidayPay({ ...input, scheduledMinutes: 9600 })).toBe(96000);
  });

  it('15시간 경계 및 비교 근로일수를 반영한다', () => {
    expect(weeklyHolidayPay({ ...input, scheduledMinutes: 3599 })).toBeNull();
    expect(weeklyHolidayPay({ ...input, scheduledMinutes: 3600 })).toBe(36000);
    expect(weeklyHolidayPay({ ...input, ordinaryDays: 24 })).toBe(40000);
  });

  it('미확인·지원 밖 조건을 임의 산정하지 않는다', () => {
    expect(weeklyHolidayPay({ ...input, confirmed: false })).toBeNull();
    expect(weeklyHolidayPay({ ...input, ordinaryDays: undefined })).toBeNull();
    expect(weeklyHolidayPay({ ...input, ordinaryDays: 1 })).toBeNull();
    expect(weeklyHolidayPay({ ...input, hourly: 0 })).toBeNull();
  });
});
