import { describe, expect, it } from 'vitest';
import { WORLD_HEIGHT } from '../../src/lib/game/world.ts';
import {
  landscapeBlocks,
  landscapeHeight,
  landscapeMesh,
  scenicTreeMesh,
} from '../../src/lib/game/world-landscape.ts';
import {
  cloudChord,
  cloudMesh,
  cloudVolumeLayers,
  cloudVolumeMesh,
  CLOUD_LEVELS,
  flightView,
  maySeeClouds,
  skyBand,
  visibleCloudRange,
} from '../../src/world/render/atmosphere.ts';

describe('world atmosphere', () => {
  it('makes three deterministic finite cloud layers within a small geometry budget', () => {
    const mesh = cloudMesh();
    expect(cloudMesh()).toEqual(mesh);
    expect(mesh.length % 18).toBe(0);
    expect(mesh.length / 18).toBeLessThan(6500);
    for (let i = 0; i < mesh.length; i += 6) {
      const normal = [mesh[i + 3]!, mesh[i + 4]!, mesh[i + 5]!].map((v) => v * 2 - 1);
      expect(Math.hypot(...normal)).toBeCloseTo(1, 5);
    }
    expect(mesh.every(Number.isFinite)).toBe(true);
    const z = Array.from(mesh).filter((_, i) => i % 6 === 2);
    for (const height of CLOUD_LEVELS) expect(z.some((v) => Math.abs(v - height) < 1)).toBe(true);
    expect(Math.max(...z)).toBeLessThan(40);
  });
  it('integrates bounded optical chords without changing cloud proxy triangles', () => {
    const surface = cloudMesh();
    const volume = cloudVolumeMesh();
    expect(volume.length).toBe(surface.length * 2);
    for (let i = 0; i < volume.length; i += 12) {
      expect(volume.slice(i, i + 6)).toEqual(surface.slice(i / 2, i / 2 + 6));
      expect(volume.slice(i + 9, i + 12).every((r) => r > 0)).toBe(true);
    }
    expect(cloudChord([2, 0, 0], [-1, 0, 0], [2, 1, 1], 10)).toBeCloseTo(4);
    expect(cloudChord([0, 1, 0], [-1, 0, 0], [2, 1, 1], 10)).toBe(0);
    expect(cloudChord([-2, 0, 0], [-1, 0, 0], [2, 1, 1], 1)).toBeCloseTo(1);
    expect(cloudChord([0, 0, 0], [0, 0, 0], [2, 1, 1], 1)).toBe(0);
  });
  it('extends continuous mountains beyond the original scenery without changing playable ground', () => {
    expect(landscapeHeight(1, 1)).toBe(-0.03);
    expect(landscapeHeight(-16, 12)).toBeCloseTo(landscapeHeight(-16.001, 12), 2);
    expect(landscapeHeight(-40, 12)).toBeGreaterThan(4);
    const mesh = landscapeMesh('spring');
    expect(mesh.every(Number.isFinite)).toBe(true);
    expect(mesh.length / 18).toBeLessThan(3500);
    // Both the fine and coarse sides must contain every 2m shared seam edge.
    const count = new Map<string, number>();
    for (let i = 0; i < mesh.length; i += 18) {
      for (let j = 0; j < 3; j += 1) {
        const a = i + j * 6;
        const b = i + ((j + 1) % 3) * 6;
        if (mesh[a] !== -16 || mesh[b] !== -16) continue;
        const lo = Math.min(mesh[a + 1]!, mesh[b + 1]!);
        const hi = Math.max(mesh[a + 1]!, mesh[b + 1]!);
        if (lo >= -16 && hi <= WORLD_HEIGHT + 16 && hi - lo === 2) {
          const key = lo + ':' + hi;
          count.set(key, (count.get(key) ?? 0) + 1);
        }
      }
    }
    expect(count.size).toBe((WORLD_HEIGHT + 32) / 2);
    expect([...count.values()].every((n) => n === 2)).toBe(true);
    expect(Array.from(mesh).some((v, i) => i % 6 === 0 && v === -44)).toBe(true);
  });
  it('skips clouds only when the downward view is entirely below the cloud layer', () => {
    expect(maySeeClouds(5, 0.64)).toBe(false);
    expect(maySeeClouds(7.5, 0.64)).toBe(true);
    expect(maySeeClouds(5, 0.35)).toBe(true);
    expect(maySeeClouds(40, 1.36)).toBe(true);
    expect(maySeeClouds(NaN, 0.64)).toBe(true);
  });
  it('culls whole cloud height ranges without changing vertices or visible boundary layers', () => {
    const { mesh, layers } = cloudVolumeLayers();
    expect(mesh).toEqual(cloudVolumeMesh());
    expect(layers).toHaveLength(3);
    let offset = 0;
    for (const layer of layers) {
      expect(layer.first).toBe(offset);
      expect(layer.count % 3).toBe(0);
      for (let i = layer.first; i < layer.first + layer.count; i += 1) {
        const z = mesh[i * 12 + 2]!;
        expect(z).toBeGreaterThanOrEqual(layer.minZ - 0.001);
        expect(z).toBeLessThanOrEqual(layer.maxZ + 0.001);
      }
      offset += layer.count;
    }
    expect(offset).toBe(mesh.length / 12);
    const low = layers[0]!;
    const high = layers[2]!;
    expect(visibleCloudRange(layers, 15, 0.64)).toEqual({ first: 0, count: low.count });
    expect(visibleCloudRange(layers, 25, -0.64)).toEqual({
      first: high.first,
      count: high.count,
    });
    expect(visibleCloudRange(layers, low.minZ, 0.64).count).toBe(low.count);
    expect(visibleCloudRange(layers, 5, 0.64).count).toBe(0);
    expect(visibleCloudRange(layers, 15, 0.5).count).toBe(offset);
    expect(visibleCloudRange(layers, 40, 1.36).count).toBe(offset);
    expect(visibleCloudRange(layers, NaN, 0.64).count).toBe(offset);
  });

  it('uses fewer triangles for scenic trees without changing the fallback landscape', () => {
    const fallback = landscapeBlocks('spring');
    const trees = fallback.filter((block) => block.color === '#816750').length;
    const mesh = scenicTreeMesh('spring');
    expect(trees).toBeGreaterThan(0);
    expect(landscapeBlocks('spring', true)).toEqual([]);
    expect(mesh.length / 18).toBeLessThan(trees * 36);
    expect(mesh.every(Number.isFinite)).toBe(true);
    expect(mesh.every((v, i) => i % 6 < 3 || (v >= 0 && v <= 1))).toBe(true);
    expect(scenicTreeMesh('spring')).toEqual(mesh);
    expect(scenicTreeMesh('winter')).not.toEqual(mesh);
  });

  it('frames the companion while ascending and labels the sky bands', () => {
    expect(flightView(40).distance).toBeLessThan(flightView(1.7).distance);
    expect(flightView(40).distance).toBeGreaterThan(6);
    expect(flightView(40).pitch).toBeGreaterThan(1.3);
    expect(flightView(40).pitch).toBeLessThan(1.48);
    expect(flightView(Infinity)).toEqual(flightView(0));
    expect([skyBand(1.7), skyBand(20), skyBand(40)]).toEqual(['저고도', '구름층', '구름 위']);
  });
});
