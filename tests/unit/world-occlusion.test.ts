import { describe, expect, it } from 'vitest';
import { occlusionBounds, occlusionOpacity, occlusionRay } from '../../src/world/render/occlusion.ts';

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

  it('bounds the projected cone conservatively across camera yaw, pitch and aspect', () => {
    for (const yaw of [0, 0.7, 1.6, 3.1, 4.8]) {
      for (const pitch of [-0.4, 0.2, 0.9, 1.4]) {
        const cy = Math.cos(yaw);
        const sy = Math.sin(yaw);
        const cp = Math.cos(pitch);
        const sp = Math.sin(pitch);
        const camera: [number, number, number] = [5 * sy * cp, 5 * cy * cp, 0.15 + 5 * sp];
        const r = occlusionRay(camera, actor, true);
        const bounds = occlusionBounds(r, yaw, pitch, 960, 540);
        for (let i = 0; i < 360; i += 15) {
          const a = (i * Math.PI) / 180;
          const p: [number, number, number] = [
            (Math.cos(a) * cy - Math.sin(a) * sy * sp) * 0.7,
            (-Math.cos(a) * sy - Math.sin(a) * cy * sp) * 0.7,
            0.52 + Math.sin(a) * cp * 0.7,
          ];
          if (occlusionOpacity(p, camera, actor, r) === 1) continue;
          const delta = p.map((v, j) => v - camera[j]!);
          const f = delta[0]! * sy + delta[1]! * cy;
          const depth = -f * cp - delta[2]! * sp;
          const px = 480 + ((delta[0]! * cy - delta[1]! * sy) * 486) / depth;
          const py = 270 + ((delta[2]! * cp - f * sp) * 486) / depth;
          expect(px).toBeGreaterThanOrEqual(bounds[0]);
          expect(px).toBeLessThanOrEqual(bounds[2]);
          expect(py).toBeGreaterThanOrEqual(bounds[1]);
          expect(py).toBeLessThanOrEqual(bounds[3]);
        }
      }
    }
  });

  it('preserves the support below the feet and disables in overview', () => {
    expect(occlusionOpacity([0, 0.3, 0], eye, actor, ray)).toBe(1);
    expect(occlusionOpacity([0, 2.5, 0.52], eye, actor, occlusionRay(eye, actor, false))).toBe(1);
    expect(occlusionRay([NaN, 0, 0], actor, true)).toEqual([0, 0, 0, 0]);
  });
});
