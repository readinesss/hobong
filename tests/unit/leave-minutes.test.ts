import { describe, expect, it } from 'vitest';
import { Calendar } from '../../src/lib/calc/calendar.ts';
import { addHours, formatDuration, isMinuteHours } from '../../src/lib/calc/duration.ts';
import { checkNewLeave, kindLabel } from '../../src/lib/calc/leave.ts';
import { rulesFor } from '../../src/lib/rules/index.ts';
import type { LeaveRecord } from '../../src/lib/store/schema.ts';

describe('분 단위 연가', () => {
  it('누계 480분이 정확히 1일이고 남은 분을 버리지 않는다', () => {
    let total = 0;
    for (let i = 0; i < 480; i += 1) total = addHours(total, 1 / 60);
    expect(total).toBe(8);
    expect(formatDuration(total)).toBe('1일');
    expect(formatDuration(65 / 60)).toBe('1시간 5분');
    expect(formatDuration(479 / 60)).toBe('7시간 59분');
    expect(isMinuteHours(0.001)).toBe(false);
    expect(isMinuteHours(1 / 60)).toBe(true);
  });

  it('지각·조퇴·외출을 구분하고 하루 상한을 분 단위로 확인한다', () => {
    const cal = new Calendar(rulesFor);
    const rules = rulesFor(2026).leave;
    const date = '2026-11-25';
    const record: LeaveRecord = {
      id: 'test',
      date,
      kind: 'early',
      hours: 479 / 60,
      memo: '',
      pool: 'annual',
    };
    expect(kindLabel('early', 35 / 60)).toBe('조퇴 35분');
    expect(kindLabel('late', 65 / 60)).toBe('지각 1시간 5분');
    expect(kindLabel('out', 1 / 60)).toBe('외출 1분');
    const check = (hours: number) =>
      checkNewLeave(rules, cal, [record], '2020-01-01', { date, kind: 'late', hours });
    expect(check(1 / 60)).toBeNull();
    expect(check(2 / 60)).toContain('넘길 수 없어요');
  });
});
