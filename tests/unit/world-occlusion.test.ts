import { describe, expect, it } from 'vitest';
import { occlusionOpacity, occlusionRay } from '../../src/world/render/occlusion.ts';

describe('camera occlusion fade', () => {
  const eye = [0, 5, 0.52] as const;
  const actor = [0, 0, 0] as const;
  const ray = occlusionRay(eye, actor, true);

  it('clears only the central foreground sight cone and feathers the edge', () => {
    expect(occlusionOpacity([0, 2.5, 0.52], eye, actor, ray)).toBe(0);
    const edge = occlusionOpacity([0.5, 2.5, 0.52], eye, actor, ray);
    expect(edge).toBeGreaterThan(0);
    expect(edge).toBeLessThan(1);
    expect(occlusionOpacity([1, 2.5, 0.52], eye, actor, ray)).toBe(1);
    expect(occlusionOpacity([0, -1, 0.52], eye, actor, ray)).toBe(1);
    expect(occlusionOpacity([0, 6, 0.52], eye, actor, ray)).toBe(1);
  });

  it('preserves the support below the feet and disables in overview', () => {
    expect(occlusionOpacity([0, 0.3, 0], eye, actor, ray)).toBe(1);
    expect(occlusionOpacity([0, 2.5, 0.52], eye, actor, occlusionRay(eye, actor, false))).toBe(1);
    expect(occlusionRay([NaN, 0, 0], actor, true)).toEqual([0, 0, 0, 0]);
  });
});
