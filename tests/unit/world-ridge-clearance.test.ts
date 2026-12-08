import { describe, expect, it } from 'vitest';
import { landingSiteMesh } from '../../src/lib/game/world-terrain.ts';
import { expeditionFloor, MOUNTAIN_SITES } from '../../src/world/core/landing-sites.ts';

describe('ridge silhouette flight clearance', () => {
  it('keeps summit and shoulder triangles below the existing expedition flight floor', () => {
    const mesh = landingSiteMesh();
    for (const site of MOUNTAIN_SITES) {
      let minimum = Infinity;
      let samples = 0;
      for (let i = 0; i < mesh.length; i += 18) {
        const ax = mesh[i]!;
        const ay = mesh[i + 1]!;
        if (Math.hypot(ax - site.x - 0.5, ay - site.y - 0.5) > 4) continue;
        for (let u = 0; u <= 32; u += 1) {
          for (let v = 0; v <= 32 - u; v += 1) {
            const a = 1 - (u + v) / 32;
            const b = u / 32;
            const c = v / 32;
            const x = a * ax + b * mesh[i + 6]! + c * mesh[i + 12]! - 0.5;
            const y = a * ay + b * mesh[i + 7]! + c * mesh[i + 13]! - 0.5;
            const z = a * mesh[i + 2]! + b * mesh[i + 8]! + c * mesh[i + 14]!;
            minimum = Math.min(minimum, expeditionFloor({ x, y }) - z);
            samples += 1;
          }
        }
      }
      expect(samples).toBeGreaterThan(10000);
      expect(minimum).toBeGreaterThan(0.1);
    }
  });
});
