import { describe, expect, it } from 'vitest';
import { fallDistance, precipitationMesh } from '../../src/world/render/precipitation.ts';

describe('world precipitation physics', () => {
  it('accelerates toward terminal velocity, with slower snow', () => {
    expect(fallDistance(0, 8)).toBe(0);
    expect(fallDistance(1, 8)).toBeLessThan(4.9);
    expect(fallDistance(11, 8) - fallDistance(10, 8)).toBeCloseTo(8, 3);
    expect(fallDistance(2, 1.4)).toBeLessThan(fallDistance(2, 8));
  });
  it('bounds geometry and skips indoors-equivalent clear and above-cloud states', () => {
    const weather = { code: 61, temperature: 8, cloud: 80, isDay: true, updated: 1 };
    const actor = { x: 5, y: 5, z: 1 };
    const mesh = precipitationMesh(weather, actor, 1, 2);
    expect(mesh.length).toBeGreaterThan(0);
    expect(mesh.length).toBeLessThanOrEqual(150 * 36);
    expect(mesh.every(Number.isFinite)).toBe(true);
    expect(precipitationMesh(weather, actor, 1, 2)).toEqual(mesh);
    expect(precipitationMesh(null, actor, 1, 2).length).toBe(0);
    expect(precipitationMesh(weather, { ...actor, z: 40 }, 1, 2).length).toBe(0);
  });
});
