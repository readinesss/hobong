import { describe, expect, it } from 'vitest';
import { heightAt } from '../../src/world/geo/terrain.ts';
describe('regional terrain height', () => {
  it('shares continuous bilinear terrain height with collision queries', () => {
    const patch = { id: 'test', lat: 37, lon: 127, heights: [0, 10, 20, 30] };
    expect(heightAt(patch, 2, 0.5, 0.5)).toBe(15);
    expect(heightAt(patch, 2, 1, 1)).toBe(30);
    expect(heightAt(patch, 2, -1, 0)).toBeNull();
    expect(heightAt(patch, 2, NaN, 0)).toBeNull();
  });
});
