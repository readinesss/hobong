import { describe, expect, it } from 'vitest';
import { laborPremium } from '../../src/lib/calc/labor-premium.ts';

describe('법정 가산분 참고 계산', () => {
  const input = {
    applicable: true,
    hourly: 12000,
    overtime: 60,
    night: 60,
    holiday: 480,
    holidayExcess: 60,
  };

  it('연장·야간·휴일 50%, 휴일 초과 100%를 기본임금 없이 합산한다', () => {
    expect(laborPremium(input)).toBe(72000);
    expect(laborPremium({ ...input, night: 0 })).toBe(66000);
  });

  it('적용 여부와 통상시급을 확인하지 않으면 계산하지 않는다', () => {
    expect(laborPremium({ ...input, applicable: false })).toBeNull();
    expect(laborPremium({ ...input, hourly: undefined })).toBeNull();
    expect(laborPremium({ ...input, overtime: -1 })).toBeNull();
    expect(laborPremium({ ...input, holiday: 0.5 })).toBeNull();
  });

  it('0원과 미확인을 구별한다', () => {
    expect(laborPremium({ ...input, overtime: 0, night: 0, holiday: 0, holidayExcess: 0 })).toBe(0);
    expect(laborPremium({ ...input, night: undefined })).toBeNull();
  });
});
