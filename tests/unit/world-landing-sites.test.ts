import { describe, expect, it } from 'vitest';
import {
  BRANCH_SITES,
  MOUNTAIN_SITES,
  matureTree,
  expeditionFloor,
  villageFlightFloor,
} from '../../src/world/core/landing-sites.ts';
import { WORLD_MAP } from '../../src/world/core/world.ts';
import {
  airPassable,
  airStart,
  planElevatedLanding,
  sampleLanding,
} from '../../src/world/core/world-flight.ts';
import { landingSiteMesh } from '../../src/lib/game/world-terrain.ts';
describe('elevated supports', () => {
  it('branches extend from real tree tiles and have exact mesh contact height', () => {
    const mesh = landingSiteMesh();
    for (const s of [...BRANCH_SITES, ...MOUNTAIN_SITES]) {
      if (s.tree) {
        expect(WORLD_MAP[s.tree.y]?.[s.tree.x]).toBe('#');
        expect(matureTree(s.tree.x, s.tree.y)).toBe(true);
        expect(villageFlightFloor(s.tree)).toBe(6);
      }
      let hits = 0;
      for (let i = 0; i < mesh.length; i += 6)
        if (
          Math.abs(mesh[i + 2]! - s.top) < 0.00001 &&
          Math.abs(mesh[i]! - s.x - 0.5) < 1.5 &&
          Math.abs(mesh[i + 1]! - s.y - 0.5) < 1.5
        )
          hits++;
      expect(hits).toBeGreaterThan(0);
      const start = { ...airStart(s), altitude: s.top + 4, expedition: s.kind === 'mountain' };
      const plan = planElevatedLanding(start);
      expect(plan?.site?.id).toBe(s.id);
      const end = sampleLanding(plan!, plan!.seconds);
      expect(end.state.altitude).toBeCloseTo(s.top + 0.02);
      expect(end.state.vx).toBe(0);
      expect(planElevatedLanding({ ...start, x: s.x + 2 })).toBeNull();
    }
  });
  it('keeps original limits unless mountain expedition is selected', () => {
    const p = MOUNTAIN_SITES[0]!;
    expect(airPassable(p, 80)).toBe(false);
    expect(airPassable(p, 80, true)).toBe(true);
    expect(airPassable(p, expeditionFloor(p) - 0.1, true)).toBe(false);
    expect(airPassable({ x: 999, y: 0 }, 80, true)).toBe(false);
  });
});
