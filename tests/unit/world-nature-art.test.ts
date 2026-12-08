import { describe, expect, it } from 'vitest';
import { flowerSites, natureMesh, reedSites } from '../../src/lib/game/world-nature.ts';
import { PLACES, WORLD_MAP, WORLD_WIDTH, WORLD_HEIGHT } from '../../src/lib/game/world.ts';
import {
  natureLod,
  nearNature,
  submitNatureRanges,
  visibleNature,
} from '../../src/lib/game/world-nature-lod.ts';

describe('world nature art', () => {
  it('keeps reed clumps on grass next to water and away from landmarks', () => {
    let count = 0;
    for (let y = 0; y < WORLD_HEIGHT; y += 1) {
      for (let x = 0; x < WORLD_WIDTH; x += 1) {
        for (const [rx, ry] of reedSites(x, y)) {
          count += 1;
          expect(WORLD_MAP[y]?.[x]).toBe('.');
          expect(PLACES.some((p) => p.x === x && p.y === y)).toBe(false);
          expect(Math.floor(rx)).toBe(x);
          expect(Math.floor(ry)).toBe(y);
          const dx = Math.round((rx - x - 0.5) / 0.35);
          const dy = Math.round((ry - y - 0.5) / 0.35);
          expect(WORLD_MAP[y + dy]?.[x + dx]).toBe('~');
        }
      }
    }
    expect(count).toBeGreaterThan(0);
  });

  it('places stable seasonal wildflowers only on open grass and never in winter', () => {
    let count = 0;
    for (let y = 0; y < WORLD_HEIGHT; y += 1) {
      for (let x = 0; x < WORLD_WIDTH; x += 1) {
        const sites = flowerSites(x, y, 'spring');
        expect(flowerSites(x, y, 'summer')).toEqual(sites);
        expect(flowerSites(x, y, 'winter')).toEqual([]);
        for (const [fx, fy] of sites) {
          count += 1;
          expect(WORLD_MAP[y]?.[x]).toBe('.');
          expect(PLACES.some((p) => p.x === x && p.y === y)).toBe(false);
          expect(Math.floor(fx)).toBe(x);
          expect(Math.floor(fy)).toBe(y);
        }
      }
    }
    expect(count).toBeGreaterThan(0);
    expect(count).toBeLessThan(150);
  });

  it('retains the entire near mesh and provides a smaller deterministic far mesh', () => {
    const lod = natureLod('spring');
    expect(lod.fullCount * 6).toBe(natureMesh('spring').length);
    expect(lod.mesh.length / 6 - lod.fullCount).toBeLessThan(lod.fullCount * 0.6);
    expect(lod.mesh.every(Number.isFinite)).toBe(true);
    expect(lod.ranges.reduce((sum, r) => sum + r.nearCount, 0)).toBe(lod.fullCount);
    for (const r of lod.ranges) {
      expect(r.nearStart + r.nearCount).toBeLessThanOrEqual(lod.fullCount);
      expect(r.farStart).toBeGreaterThanOrEqual(lod.fullCount);
      expect(r.farStart + r.farCount).toBeLessThanOrEqual(lod.mesh.length / 6);
    }
    const chunk = lod.ranges[0]!;
    expect(nearNature(chunk, [4, 4, 5], 0, false)).toBe(true);
    expect(nearNature(chunk, [4, 4, 47], 2, true)).toBe(false);
    expect(nearNature(chunk, [4, 4, 21], 1, true)).toBe(true);
    expect(nearNature(chunk, [4, 4, 21], 1, false)).toBe(false);
    expect(visibleNature(chunk, [4, 4, 10], 0, Math.PI / 2, 1)).toBe(true);
    expect(visibleNature(chunk, [4, 4, -20], 0, Math.PI / 2, 1)).toBe(false);
    expect(visibleNature(chunk, [4, 4, 10], 0, Math.PI / 2, 0)).toBe(true);
  });

  it('merges visible adjacent ranges without changing the ordered submitted vertices', () => {
    let savedCalls = 0;
    for (const season of ['spring', 'summer', 'autumn', 'winter'] as const) {
      const lod = natureLod(season);
      for (const z of [3, 15, 40]) {
        for (const quality of [0, 1, 2]) {
          for (const yaw of [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2]) {
            const eye: [number, number, number] = [12, 8, z];
            const pitch = 0.9;
            const aspect = 1.6;
            const expected: number[] = [];
            const near = lod.ranges.map(() => true);
            const original = [...near];
            let originalCalls = 0;
            for (const [i, range] of lod.ranges.entries()) {
              if (!visibleNature(range, eye, yaw, pitch, aspect)) continue;
              const close = nearNature(range, eye, quality, original[i]!);
              original[i] = close;
              const start = close ? range.nearStart : range.farStart;
              const count = close ? range.nearCount : range.farCount;
              if (count) originalCalls += 1;
              for (let j = 0; j < count; j += 1) expected.push(start + j);
            }
            const actual: number[] = [];
            const result = submitNatureRanges(
              lod.ranges,
              near,
              eye,
              yaw,
              pitch,
              aspect,
              quality,
              (first, count) => {
                for (let j = 0; j < count; j += 1) actual.push(first + j);
              },
            );
            expect(actual.length).toBe(expected.length);
            expect(actual.every((v, i) => v === expected[i])).toBe(true);
            expect(near).toEqual(original);
            expect(result.vertices).toBe(expected.length);
            expect(result.calls).toBeLessThanOrEqual(originalCalls);
            savedCalls += originalCalls - result.calls;
          }
        }
      }
    }
    expect(savedCalls).toBeGreaterThan(0);
  });

  it('keeps actual chunk geometry inside the conservative culling volume', () => {
    for (const season of ['spring', 'winter'] as const) {
      const lod = natureLod(season);
      for (const range of lod.ranges) {
        for (const [start, count] of [
          [range.nearStart, range.nearCount],
          [range.farStart, range.farCount],
        ] as const) {
          for (let i = start; i < start + count; i += 1) {
            const x = lod.mesh[i * 6]!;
            const y = lod.mesh[i * 6 + 1]!;
            const z = lod.mesh[i * 6 + 2]!;
            // Shader gusts add at most 0.08 x and 0.046 y.
            if (
              x - 0.08 < range.x - 1 ||
              x + 0.08 > range.x + range.width + 1 ||
              y - 0.046 < range.y - 1 ||
              y + 0.046 > range.y + range.height + 1 ||
              z < -0.2 ||
              z > range.top
            )
              throw new Error('chunk bound');
          }
        }
      }
    }
  });

  it('preserves tall crowns at the top of the frustum and rejects empty offscreen boxes', () => {
    const lod = natureLod('spring');
    const tall = lod.ranges.find((range) => range.top > 3)!;
    expect(tall).toBeDefined();
    const x = tall.x + tall.width / 2;
    const y = tall.y + tall.height / 2;
    const eye: [number, number, number] = [x, y + 12, tall.top];
    expect(visibleNature(tall, eye, 0, 0, 0.5)).toBe(true);
    expect(nearNature(tall, [x, y, tall.top + 10.01], 0, false)).toBe(false);
    expect(nearNature(tall, [x, y, tall.top + 9.99], 0, false)).toBe(true);
    const flat = { ...tall, top: 3 };
    expect(visibleNature(flat, [x + 20, y + 5, 3], 0, 0, 0.5)).toBe(false);
  });

  it('generates deterministic finite seasonal meshes within a bounded triangle budget', () => {
    const spring = natureMesh('spring');
    const winter = natureMesh('winter');
    expect(natureMesh('spring')).toEqual(spring);
    expect(spring.length).toBeGreaterThan(winter.length);
    for (const mesh of [spring, winter, natureMesh('summer'), natureMesh('autumn')]) {
      expect(mesh.length % 18).toBe(0);
      expect(mesh.length / 18).toBeLessThan(65000);
      expect(mesh.every(Number.isFinite)).toBe(true);
      expect(mesh.every((v, i) => i % 6 < 3 || (v >= 0 && v <= 1))).toBe(true);
    }
  });
});
