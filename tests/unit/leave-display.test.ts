import { describe, expect, it } from 'vitest';
import { formatDetailedDuration, formatDuration } from '../../src/lib/calc/duration.ts';

describe('분 단위 연가 표시', () => {
  it('일·시간·분을 정확히 보이고 소수 시간을 노출하지 않는다', () => {
    expect(formatDetailedDuration(16 + 5 / 60)).toBe('2일 0시간 5분');
    expect(formatDetailedDuration(18 + 10 / 60)).toBe('2일 2시간 10분');
    expect(formatDetailedDuration(16)).toBe('2일 0시간');
    expect(formatDuration(5 / 60)).toBe('5분');
    expect(formatDuration(10 / 60)).toBe('10분');
    expect(formatDuration(65 / 60)).toBe('1시간 5분');
  });
});
