import { describe, expect, it } from 'vitest';
import { newPlant, solveLeg, stepPlant, minus } from '../../src/lib/game/world-leg-ik.ts';

describe('두 관절 IK와 월드 공간 접지', () => {
  it('도달 가능한 목표 및 도달 불가능한 목표에서 뼈 길이를 보존한다', () => {
    for (const target of [
      [0, 0, 0],
      [0, 0, 8],
      [0, 0, 0.4],
    ] as const) {
      const hip: [number, number, number] = [0, 0, 0.4];
      const result = solveLeg(hip, [...target], 0.25, 0.23, [0, -1, 0]);
      expect(Math.hypot(...minus(result.knee, hip))).toBeCloseTo(0.25, 6);
      expect(Math.hypot(...minus(result.foot, result.knee))).toBeCloseTo(0.23, 6);
    }
    expect(solveLeg([0, 0, 0.4], [0, 0, 0], 0.25, 0.23, [0, -1, 0]).foot[2]).toBeCloseTo(0, 6);
  });
  it('지지하는 발은 이동하는 몸체의 목표를 따라 미끄러지지 않는다', () => {
    const foot = newPlant([1, 2, 0.055]);
    for (let i = 0; i < 10; i += 1) {
      expect(stepPlant(foot, [2, 2, 0.055], 0.03, 0.08, false)).toEqual([1, 2, 0.055]);
    }
    expect(stepPlant(foot, [1.2, 2, 0.055], 0.05, 0.08, true)[2]).toBeGreaterThan(0.055);
    for (let i = 0; i < 5; i += 1) stepPlant(foot, [1.2, 2, 0.055], 0.05, 0.08, true);
    expect(foot.anchor).toEqual([1.2, 2, 0.055]);
    expect(foot.swingTo).toBeNull();
  });
});
