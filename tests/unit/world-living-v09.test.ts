import { describe, expect, it } from 'vitest';
import { natureMesh } from '../../src/lib/game/world-nature.ts';
import { readScenery, SCENERY_IDS } from '../../src/lib/game/world-scenery.ts';
import {
  airStart,
  airCruise,
  airLand,
  airTile,
  CANOPY_CLEARANCE,
} from '../../src/lib/game/world-flight.ts';
import { SEASONS } from '../../src/lib/game/world-life.ts';
import { walkable } from '../../src/lib/game/world.ts';

describe('살아 있는 세계', () => {
  it('계절별 자연 메시가 유한하고 색과 삼각형이 유효하다', () => {
    const meshes = SEASONS.map(natureMesh);
    for (const mesh of meshes) {
      expect(mesh.length).toBeGreaterThan(1000);
      expect(mesh.length % 18).toBe(0);
      expect(mesh.every(Number.isFinite)).toBe(true);
      expect(mesh.every((v, i) => i % 6 < 3 || (v >= 0 && v <= 1))).toBe(true);
    }
    expect(meshes[0]!.some((v, i) => v !== meshes[3]![i])).toBe(true);
  });
  it('고도가 충분할 때만 내륙 숲을 넘고 숲 위에서는 하강 한계를 지킨다', () => {
    const start = airStart({ x: 4, y: 5 });
    let low = start;
    for (let i = 0; i < 15; i += 1) low = airCruise(low, ['right'], 0.05);
    expect(airTile(low)).toEqual({ x: 4, y: 5 });
    let high = { ...start, altitude: 3.5 };
    for (let i = 0; i < 8; i += 1) high = airCruise(high, ['right'], 0.05);
    expect(airTile(high)).toEqual({ x: 5, y: 5 });
    expect(airLand(high)).toEqual(start.lastLand);
    for (let i = 0; i < 40; i += 1) high = airCruise({ ...high, vx: 0, vy: 0 }, [], 0.05, -1);
    expect(high.altitude).toBe(CANOPY_CLEARANCE);
    expect(walkable(airLand(high))).toBe(true);
  });
  it('풍경 수첩은 28가지 허용 기록만 보존하고 중복과 손상값을 걸러낸다', () => {
    expect(SCENERY_IDS.length).toBe(28);
    expect(readScenery(null)).toEqual([]);
    expect(readScenery('["home:spring","home:spring","lake:winter"]')).toEqual([
      'home:spring',
      'lake:winter',
    ]);
    expect(readScenery('["home:invalid"]')).toBeNull();
    expect(readScenery('{"salary":100}')).toBeNull();
    expect(readScenery('x'.repeat(2049))).toBeNull();
  });
});
