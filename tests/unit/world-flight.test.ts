import { describe, expect, it } from 'vitest';
import {
  airAdvance,
  airCruise,
  airLand,
  airStart,
  airStick,
  airTile,
  MAX_ALTITUDE,
} from '../../src/lib/game/world-flight.ts';
import { walkable } from '../../src/lib/game/world.ts';

describe('연속 자유 비행', () => {
  it('물 위에서도 부드럽게 이동하고 안전한 곳으로 착지한다', () => {
    let air = airStart({ x: 6, y: 2 });
    for (let i = 0; i < 6; i += 1) air = airAdvance(air, ['right'], 0.05);
    expect(air.x).toBeCloseTo(7.08);
    expect(airTile(air)).toEqual({ x: 7, y: 2 });
    expect(airLand(air)).toEqual({ x: 6, y: 2 });
    for (let i = 0; i < 6; i += 1) air = airAdvance(air, ['right'], 0.05);
    expect(airLand(air)).toEqual({ x: 8, y: 2 });
  });
  it('시간 지연과 대각선 가속, 나무 충돌 및 고도 범위를 제한한다', () => {
    const start = airStart({ x: 1, y: 1 });
    const next = airAdvance(start, ['right', 'down'], 100);
    expect(Math.hypot(next.x - start.x, next.y - start.y)).toBeCloseTo(0.18);
    let air = start;
    for (let i = 0; i < 200; i += 1) air = airAdvance(air, ['left'], 0.05, 1);
    expect(airTile(air).x).toBe(1);
    expect(air.altitude).toBe(MAX_ALTITUDE);
    for (let i = 0; i < 200; i += 1) air = airAdvance(air, [], 0.05, -1);
    expect(air.altitude).toBe(1.2);
    expect(walkable(airLand(air))).toBe(true);
  });
  it('키보드와 스틱 모두 구름층 위까지 상승하고 안전하게 내려온다', () => {
    let keys = airStart({ x: 6, y: 2 });
    let stick = keys;
    for (let i = 0; i < 200; i += 1) {
      keys = airCruise(keys, [], 0.05, 1);
      stick = airStick(stick, { x: 0, y: 0 }, 0.05, 1, 0);
    }
    expect(keys.altitude).toBe(MAX_ALTITUDE);
    expect(stick.altitude).toBe(MAX_ALTITUDE);
    expect(airLand(keys)).toEqual({ x: 6, y: 2 });
    for (let i = 0; i < 200; i += 1) keys = airCruise(keys, [], 0.05, -1);
    expect(keys.altitude).toBe(1.2);
  });
  it('고도만 조절할 때 기존 순항 속도를 잃지 않는다', () => {
    const moving = airCruise(airStart({ x: 6, y: 2 }), ['right'], 0.05);
    const raised = airAdvance(moving, [], 0.05, 1);
    expect(raised.altitude).toBeGreaterThan(moving.altitude);
    expect(raised.x).toBe(moving.x);
    expect(raised.vx).toBe(moving.vx);
    expect(raised.vy).toBe(moving.vy);
    expect(airCruise(raised, ['right'], 0.05).x).toBeGreaterThan(raised.x);
  });
  it('비정상 카메라와 고도 입력은 비행 상태를 오염시키지 않는다', () => {
    const start = airStart({ x: 6, y: 2 });
    for (const invalid of [NaN, Infinity, -Infinity]) {
      const immediate = airAdvance(start, ['right'], 0.05, invalid, invalid);
      const keys = airCruise(start, ['right'], 0.05, invalid, invalid);
      const stick = airStick(start, { x: 1, y: 0 }, 0.05, invalid, invalid);
      expect(immediate).toEqual(start);
      for (const air of [keys, stick]) {
        expect(air).toEqual({ ...start, vx: 0, vy: 0 });
        expect(airCruise(air, ['right'], 0.05).x).toBeGreaterThan(start.x);
      }
    }
  });
  it('연속 비행의 가속·감속은 유한하며 정지와 충돌을 보장한다', () => {
    let air = airStart({ x: 1, y: 1 });
    air = airCruise(air, ['right'], 0.05);
    expect(air.vx).toBeGreaterThan(0);
    expect(air.vx).toBeLessThan(3.6);
    for (let i = 0; i < 15; i += 1) air = airCruise(air, ['right'], 0.05);
    expect(air.x).toBeGreaterThan(2);
    for (let i = 0; i < 40; i += 1) air = airCruise(air, [], 0.05);
    expect(air.vx).toBe(0);
    expect(air.vy).toBe(0);
    for (let i = 0; i < 120; i += 1) air = airCruise(air, ['left'], 0.05);
    expect(airTile(air).x).toBe(1);
    expect(walkable(airLand(air))).toBe(true);
  });
});
