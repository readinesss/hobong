import { describe, expect, it } from 'vitest';
import { groundMesh, worldSceneTerrain } from '../../src/lib/game/world-terrain.ts';
import { meshBlocks } from '../../src/lib/game/world-mesh.ts';
import { worldBlocks } from '../../src/lib/game/world-voxel.ts';
import { WORLD_HEIGHT, WORLD_MAP, WORLD_WIDTH } from '../../src/lib/game/world.ts';

describe('continuous world terrain', () => {
  it('covers every tile at the original surface elevation while removing buried geometry', () => {
    const mesh = groundMesh('spring');
    expect(mesh.length % 18).toBe(0);
    expect(mesh.length / 18).toBeLessThan(WORLD_WIDTH * WORLD_HEIGHT * 6);
    expect(mesh.every(Number.isFinite)).toBe(true);
    expect(mesh.every((value, i) => i % 6 < 3 || (value >= 0 && value <= 1))).toBe(true);
    let area = 0;
    for (let i = 0; i < mesh.length; i += 18) {
      const ax = mesh[i]!;
      const ay = mesh[i + 1]!;
      const az = mesh[i + 2]!;
      const bx = mesh[i + 6]!;
      const by = mesh[i + 7]!;
      const bz = mesh[i + 8]!;
      const cx = mesh[i + 12]!;
      const cy = mesh[i + 13]!;
      const cz = mesh[i + 14]!;
      if (az !== bz || bz !== cz) continue;
      const x = Math.floor((ax + bx + cx) / 3);
      const y = Math.floor((ay + by + cy) / 3);
      const expected = WORLD_MAP[y]?.[x] === '~' ? -0.13 : 0;
      expect(az).toBeCloseTo(expected, 5);
      area += Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / 2;
    }
    expect(area).toBe(WORLD_WIDTH * WORLD_HEIGHT);
  });

  it('shares land vertex colors at seams and preserves the seasonal palette', () => {
    const mesh = groundMesh('spring');
    const seen = new Map<string, string>();
    for (let i = 0; i < mesh.length; i += 18) {
      if (mesh[i + 2] !== 0 || mesh[i + 8] !== 0 || mesh[i + 14] !== 0) continue;
      for (const offset of [0, 6, 12]) {
        const at = i + offset;
        const key = mesh[at] + ':' + mesh[at + 1];
        const rgb = Array.from(mesh.slice(at + 3, at + 6)).join(',');
        if (seen.has(key)) expect(rgb).toBe(seen.get(key));
        else seen.set(key, rgb);
      }
    }
    expect(groundMesh('spring')).toEqual(mesh);
    expect(groundMesh('winter')).not.toEqual(mesh);
  });

  it('retains the scenery and reduces the complete ground and prop mesh budget', () => {
    const old = meshBlocks(worldBlocks('spring', null, undefined, true));
    const base = worldBlocks('spring', null, undefined, true).filter(
      (b) => b.z === -0.28 && b.w === 1 && b.d === 1,
    );
    expect(base).toHaveLength(WORLD_WIDTH * WORLD_HEIGHT);
    expect(groundMesh('spring').length).toBeLessThan(meshBlocks(base).length / 2);
    expect(worldSceneTerrain('spring', null).length).toBeLessThan(old.length + 120000);
    expect(worldSceneTerrain('spring', null).every(Number.isFinite)).toBe(true);
  });
});
