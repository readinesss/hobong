import { describe, expect, it } from 'vitest';
import { severanceReference } from '../../src/lib/calc/severance-reference.ts';

describe('퇴직금 참고 계산', () => {
  it('1년 30일분과 재직일수 비례 계산', () => {
    expect(severanceReference(true, 365, 100000, 90000)).toBe(3000000);
    expect(severanceReference(true, 730, 100000, 90000)).toBe(6000000);
  });

  it('통상임금이 더 높으면 그 값을 적용한다', () => {
    expect(severanceReference(true, 365, 90000, 120000)).toBe(3600000);
  });

  it('요건·입력 미확인과 지원 범위 밖을 구별한다', () => {
    expect(severanceReference(false, 365, 100000, 90000)).toBeNull();
    expect(severanceReference(true, 364, 100000, 90000)).toBeNull();
    expect(severanceReference(true, 365, undefined, 90000)).toBeNull();
    expect(severanceReference(true, 365, -1, 90000)).toBeNull();
    expect(severanceReference(true, 365, 0, 0)).toBeNull();
  });
});
