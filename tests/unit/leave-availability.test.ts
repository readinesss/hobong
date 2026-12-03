import { describe, expect, it } from 'vitest';
import { leaveAvailability } from '../../src/lib/calc/leave-availability.ts';

describe('실제 사용 가능 연가', () => {
  it('올해 보상·저축 예정만 빼고 다른 해 저축과 시간외 저축은 제외한다', () => {
    const result = leaveAvailability(80, 2026, 8, { compDays: 3 }, [
      { kind: 'carry', year: 2026, hours: 16 },
      { kind: 'carry', year: 2025, hours: 40 },
      { kind: 'overtime', year: 2026, hours: 8 },
      { kind: 'opening', year: 2026, hours: 32 },
    ]);
    expect(result).toEqual({ compHours: 24, savingHours: 16, availableHours: 40 });
  });

  it('명시적 보상 계획이 없으면 최대 추정치를 차감하지 않는다', () => {
    expect(leaveAvailability(80, 2026, 8, null, []).availableHours).toBe(80);
    expect(leaveAvailability(80, 2026, 8, { compDays: null }, []).availableHours).toBe(80);
  });

  it('분 단위를 보존하며 과다 배정은 숨기지 않는다', () => {
    const result = leaveAvailability(8, 2026, 8, { compDays: 1 }, [
      { kind: 'carry', year: 2026, hours: 1 / 60 },
    ]);
    expect(result.availableHours).toBe(-1 / 60);
  });
});
