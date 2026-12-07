import { describe, expect, it } from 'vitest';
import {
  BRANCH_SITES,
  MOUNTAIN_SITES,
  supportFootTarget,
} from '../../src/world/core/landing-sites.ts';

describe('elevated support foot targets', () => {
  it('keeps branch feet on the top face in every heading', () => {
    for (const site of BRANCH_SITES) {
      const x = site.x + 0.5;
      const y = site.y + 0.5;
      for (let i = 0; i < 36; i += 1) {
        const angle = (i * Math.PI) / 18;
        const foot = supportFootTarget(site, x + Math.cos(angle), y + Math.sin(angle));
        expect(foot[0]).toBeGreaterThanOrEqual(x - 0.36);
        expect(foot[0]).toBeLessThanOrEqual(site.tree!.x + 0.56);
        expect(Math.abs(foot[1] - y)).toBeLessThanOrEqual(0.191);
        expect(foot[2]).toBeCloseTo(site.top + 0.055);
      }
    }
  });

  it('preserves feet inside the mountain top and clamps exterior targets', () => {
    for (const site of MOUNTAIN_SITES) {
      const x = site.x + 0.5;
      const y = site.y + 0.5;
      expect(supportFootTarget(site, x + 0.1, y)).toEqual([x + 0.1, y, site.top + 0.055]);
      for (let i = 0; i < 36; i += 1) {
        const angle = (i * Math.PI) / 18;
        const foot = supportFootTarget(site, x + 4 * Math.cos(angle), y + 4 * Math.sin(angle));
        expect(Math.hypot(foot[0] - x, foot[1] - y)).toBeLessThanOrEqual(0.760001);
        expect(foot[2]).toBeCloseTo(site.top + 0.055);
      }
    }
  });
});
