import { describe, expect, it } from 'vitest';
import { rayEllipsoid } from '../../src/world/render/ray-lighting.ts';
import { sunBasis } from '../../src/lib/game/world-shadows.ts';

describe('bounded ray lighting', () => {
  it('finds the nearest positive intersection and rejects a ray behind or outside the proxy', () => {
    expect(rayEllipsoid([0, 0, -3], [0, 0, 1], [1, 1, 1])).toBeCloseTo(2);
    expect(rayEllipsoid([0, 0, 0], [1, 0, 0], [2, 1, 1])).toBeCloseTo(2);
    expect(rayEllipsoid([0, 0, -3], [0, 0, -1], [1, 1, 1])).toBe(-1);
    expect(rayEllipsoid([2, 0, -3], [0, 0, 1], [1, 1, 1])).toBe(-1);
    expect(rayEllipsoid([0, 0, 0], [0, 0, 0], [1, 1, 1])).toBe(-1);
  });
  it('uses one stable quantized sun basis in both shadow passes', () => {
    const a = sunBasis([0.6, 0.1, 0.8]);
    const b = sunBasis([0.601, 0.101, 0.8]);
    expect(a).toEqual(b);
    expect(sunBasis([-0.6, 0.1, 0.8]).key).not.toBe(a.key);
    for (const v of [a.right, a.up, a.sun]) expect(Math.hypot(...v)).toBeCloseTo(1);
    const dot = (x: number[], y: number[]) => x.reduce((s, v, i) => s + v * y[i]!, 0);
    expect(dot(a.right, a.up)).toBeCloseTo(0);
    expect(dot(a.sun, a.up)).toBeCloseTo(0);
    expect(dot(a.sun, a.right)).toBeCloseTo(0);
  });
});
