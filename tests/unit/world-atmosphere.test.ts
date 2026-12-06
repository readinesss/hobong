import { describe, expect, it } from 'vitest';
import { landscapeHeight, landscapeMesh } from '../../src/lib/game/world-landscape.ts';
import { cloudMesh, CLOUD_LEVELS, flightView, skyBand } from '../../src/world/render/atmosphere.ts';

describe('world atmosphere', () => {
  it('makes three deterministic finite cloud layers within a small geometry budget', () => {
    const mesh = cloudMesh();
    expect(cloudMesh()).toEqual(mesh);
    expect(mesh.length % 18).toBe(0);
    expect(mesh.length / 18).toBeLessThan(5000);
    expect(mesh.every(Number.isFinite)).toBe(true);
    const z = Array.from(mesh).filter((_, i) => i % 6 === 2);
    for (const height of CLOUD_LEVELS) expect(z.some((v) => Math.abs(v - height) < 1)).toBe(true);
    expect(Math.max(...z)).toBeLessThan(40);
  });
  it('extends continuous mountains beyond the original scenery without changing playable ground', () => {
    expect(landscapeHeight(1, 1)).toBe(-0.03);
    expect(landscapeHeight(-16, 12)).toBeCloseTo(landscapeHeight(-16.001, 12), 2);
    expect(landscapeHeight(-40, 12)).toBeGreaterThan(4);
    const mesh = landscapeMesh('spring');
    expect(mesh.every(Number.isFinite)).toBe(true);
    expect(mesh.length / 18).toBeLessThan(8000);
    expect(Array.from(mesh).some((v, i) => i % 6 === 0 && v === -44)).toBe(true);
  });
  it('frames the companion while ascending and labels the sky bands', () => {
    expect(flightView(40).distance).toBeGreaterThan(flightView(1.7).distance);
    expect(flightView(40).pitch).toBeGreaterThan(flightView(1.7).pitch);
    expect(flightView(Infinity)).toEqual(flightView(0));
    expect([skyBand(1.7), skyBand(20), skyBand(40)]).toEqual(['저고도', '구름층', '구름 위']);
  });
});
