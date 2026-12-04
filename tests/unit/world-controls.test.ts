import { describe, expect, it } from 'vitest';
import {
  cameraAngle,
  relativeHeldStep,
  relativeTileStep,
  screenVector,
} from '../../src/lib/game/world-controls.ts';
import { airAdvance, airCruise, airStart } from '../../src/lib/game/world-flight.ts';
import { flyTo, takeOff } from '../../src/lib/game/world-life.ts';
import { walkable, type Direction, type Point } from '../../src/lib/game/world.ts';

describe('카메라 기준 이동', () => {
  it('임의 회전 각도에서 네 방향과 대각선이 실제 화면 축과 일치한다', () => {
    const directions: Direction[] = ['right', 'left', 'up', 'down'];
    const wanted = [
      [1, 0],
      [-1, 0],
      [0, -1],
      [0, 1],
    ];
    for (let i = 0; i < 64; i += 1) {
      const angle = cameraAngle(i / 16);
      for (const [j, direction] of directions.entries()) {
        const v = screenVector([direction], angle);
        expect(v.x * Math.cos(angle) - v.y * Math.sin(angle)).toBeCloseTo(wanted[j]![0]!, 9);
        expect(v.x * Math.sin(angle) + v.y * Math.cos(angle)).toBeCloseTo(wanted[j]![1]!, 9);
      }
      const d = screenVector(['up', 'right'], angle);
      expect(Math.hypot(d.x, d.y)).toBeCloseTo(Math.SQRT2);
    }
    expect(screenVector(['up', 'down'], 1.3)).toEqual({ x: 0, y: 0 });
  });

  it('타일 이동은 카메라 회전과 함께 바뀌고 막힌 모서리를 통과하지 않는다', () => {
    const p = { x: 4, y: 3 };
    const open = () => true;
    expect(relativeTileStep(p, 'right', cameraAngle(0), open)).toEqual({ x: 5, y: 2 });
    expect(relativeTileStep(p, 'right', cameraAngle(1), open)).toEqual({ x: 3, y: 2 });
    expect(relativeTileStep(p, 'right', cameraAngle(2), open)).toEqual({ x: 3, y: 4 });
    expect(relativeTileStep(p, 'right', cameraAngle(3), open)).toEqual({ x: 5, y: 4 });
    expect(relativeTileStep({ x: 1, y: 1 }, 'right', cameraAngle(0), walkable)).toEqual({
      x: 2,
      y: 1,
    });
    const blocked = (p: Point) => p.x === 5 && p.y === 2;
    expect(relativeTileStep(p, 'right', cameraAngle(0), blocked)).toBe(p);
  });

  it('자유 비행의 가속 및 단발 이동에 실제 회전 각도를 적용한다', () => {
    const start = airStart({ x: 4, y: 3 });
    for (const angle of [0, Math.PI / 4, Math.PI / 2, Math.PI, 3.7]) {
      for (const move of [airAdvance, airCruise]) {
        const next = move(start, ['right'], 0.05, 0, angle);
        const dx = next.x - start.x;
        const dy = next.y - start.y;
        expect(dx * Math.cos(angle) - dy * Math.sin(angle)).toBeGreaterThan(0);
        expect(dx * Math.sin(angle) + dy * Math.cos(angle)).toBeCloseTo(0, 8);
      }
    }
  });

  it('대각선 활공도 한 번만 차감하고 벽과 범위를 넘지 않는다', () => {
    const f = takeOff({ x: 4, y: 3 })!;
    const next = flyTo(f, { x: 5, y: 2 });
    expect(next.remaining).toBe(4);
    expect(next.point).toEqual({ x: 5, y: 2 });
    expect(flyTo(f, { x: 8, y: 3 })).toBe(f);
    expect(flyTo(takeOff({ x: 1, y: 1 })!, { x: 2, y: 0 }).point).toEqual({ x: 1, y: 1 });
  });
});

describe('동시 방향 입력', () => {
  it('카메라 각도에 맞춰 합성하고 상반된 방향은 정지한다', () => {
    const p = { x: 4, y: 3 };
    const open = () => true;
    expect(relativeHeldStep(p, ['up', 'right'], Math.PI / 4, open)).toEqual({ x: 4, y: 2 });
    expect(relativeHeldStep(p, ['up', 'down'], Math.PI / 4, open)).toBe(p);
    expect(relativeHeldStep(p, ['left', 'right'], 1.3, open)).toBe(p);
  });
});
