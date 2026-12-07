import { describe, expect, it } from 'vitest';
import {
  groundClear,
  groundLineClear,
  groundToward,
  stickVector,
  walkAnalog,
} from '../../src/lib/game/world-analog.ts';
import { airStart, airStick } from '../../src/lib/game/world-flight.ts';

describe('아날로그 모바일 조작', () => {
  it('데드존, 최대 속도, 비정상 입력을 제한한다', () => {
    expect(stickVector(0.05, 0.05)).toEqual({ x: 0, y: 0 });
    expect(stickVector(Infinity, 1)).toEqual({ x: 0, y: 0 });
    expect(Math.hypot(...Object.values(stickVector(2, 2)))).toBeCloseTo(1);
    expect(stickVector(0.5, 0).x).toBeLessThan(stickVector(1, 0).x);
  });
  it('걷기는 연속 좌표를 쓰고 숲과 경계를 통과하지 않는다', () => {
    let p = { x: 1, y: 1 };
    p = walkAnalog(p, { x: 1, y: 0 }, 0, 0.05);
    expect(p.x).toBeCloseTo(1.155);
    for (let i = 0; i < 80; i++) {
      p = walkAnalog(p, { x: -1, y: 0 }, 0, 0.05);
      expect(groundClear(p)).toBe(true);
    }
    expect(p.x).toBeGreaterThan(0.5);
  });
  it('walks diagonal continuous routes and rejects blocked swept footprints', () => {
    const start = { x: 3, y: 2 };
    const goal = { x: 4.1, y: 3.2 };
    expect(groundLineClear(start, goal)).toBe(true);
    const first = groundToward(start, goal, 0.05);
    expect(first.x).toBeGreaterThan(start.x);
    expect(first.y).toBeGreaterThan(start.y);
    expect(Math.hypot(first.x - start.x, first.y - start.y)).toBeCloseTo(0.155);
    let p = start;
    for (let i = 0; i < 20; i += 1) p = groundToward(p, goal, 0.05);
    expect(p.x).toBeCloseTo(goal.x, 8);
    expect(p.y).toBeCloseTo(goal.y, 8);
    expect(groundLineClear({ x: 6, y: 1 }, { x: 8, y: 1 })).toBe(false);
  });
  it('비행도 조이스틱 강도와 실제 카메라 방향에 비례한다', () => {
    const start = airStart({ x: 4, y: 3 });
    const slow = airStick(start, { x: 0.5, y: 0 }, 0.05, 0, Math.PI / 2);
    const fast = airStick(start, { x: 1, y: 0 }, 0.05, 0, Math.PI / 2);
    expect(fast.x).toBeCloseTo(start.x);
    expect(fast.y).toBeLessThan(slow.y);
  });
});
