import { describe, expect, it } from 'vitest';
import { flowerSites, natureMesh, reedSites } from '../../src/lib/game/world-nature.ts';
import { PLACES, WORLD_MAP, WORLD_WIDTH, WORLD_HEIGHT } from '../../src/lib/game/world.ts';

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
