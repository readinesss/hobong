import { describe, expect, it } from 'vitest';
import { createTerrainMemo, landingSiteMesh } from '../../src/lib/game/world-terrain.ts';
import { emptyWorldLife } from '../../src/world/core/world-life.ts';
import { MOUNTAIN_SITES } from '../../src/world/core/landing-sites.ts';
import { flightBankTarget } from '../../src/world/render/motion.ts';

describe('scenery refinement', () => {
  it('reuses the static mesh for unrelated game actions and invalidates visual changes', () => {
    const memo = createTerrainMemo();
    const life = emptyWorldLife();
    const original = memo('spring', life);
    expect(memo('spring', { ...life, fish: ['silver'], greeted: true })).toBe(original);
    const garden = memo('spring', { ...life, garden: 'bloom' });
    expect(garden).not.toBe(original);
    const decor = memo('spring', { ...life, garden: 'bloom', decoration: 'lantern' });
    expect(decor).not.toBe(garden);
    expect(memo('winter', life)).not.toBe(decor);
  });

  it('keeps the exact octagonal summit contact area with a bounded skirt mesh', () => {
    const mesh = landingSiteMesh();
    expect(mesh.every(Number.isFinite)).toBe(true);
    expect(mesh.length / 18).toBeLessThanOrEqual(128);
    for (const site of MOUNTAIN_SITES) {
      let area = 0;
      for (let i = 0; i < mesh.length; i += 18) {
        const ax = mesh[i]!;
        const ay = mesh[i + 1]!;
        const bx = mesh[i + 6]!;
        const by = mesh[i + 7]!;
        const cx = mesh[i + 12]!;
        const cy = mesh[i + 13]!;
        if (Math.hypot(ax - site.x - 0.5, ay - site.y - 0.5) > 1) continue;
        const onSummit = [2, 8, 14].every(
          (offset) => Math.abs(mesh[i + offset]! - site.top) <= 0.001,
        );
        if (!onSummit) continue;
        area += Math.abs((bx - ax) * (cy - ay) - (by - ay) * (cx - ax)) / 2;
      }
      expect(area).toBeCloseTo(2 * Math.sqrt(2) * 0.9 ** 2, 3);
    }
  });

  it('keeps bank angle consistent across render rates and bounded at extreme rates', () => {
    expect(flightBankTarget(0.032, 0.032)).toBeCloseTo(flightBankTarget(0.1, 0.1));
    expect(flightBankTarget(100, 0.032)).toBe(-0.4);
    expect(flightBankTarget(-100, 0.032)).toBe(0.4);
    expect(flightBankTarget(1, 0)).toBe(0);
    expect(flightBankTarget(NaN, 1)).toBe(0);
  });
});
