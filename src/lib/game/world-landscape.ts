import type { Block } from './world-voxel.ts';
import { WORLD_HEIGHT, WORLD_WIDTH } from './world.ts';
import type { Season } from './world-life.ts';

/** Scenic geometry is separate from collision tiles; no save or movement rules change. */
export function landscapeBlocks(season: Season): Block[] {
  const result: Block[] = [];
  const snow = season === 'winter';
  const fall = season === 'autumn';
  const meadow = snow ? '#dce9ec' : fall ? '#c4ad72' : '#91ba77';
  const hill = snow ? '#b8d1d6' : fall ? '#a9a06d' : '#83a776';
  const forest = snow ? '#8eafb2' : fall ? '#aa7850' : '#63936f';
  function box(x: number, y: number, z: number, w: number, d: number, h: number, color: string) {
    result.push({ x, y, z, w, d, h, color });
  }
  // Extend the scene beyond the playable boundary; scenery stays well below the paths.
  box(-14, -14, -1.1, WORLD_WIDTH + 28, WORLD_HEIGHT + 28, 0.65, meadow);
  for (let y = -12; y < WORLD_HEIGHT + 12; y += 3) {
    for (let x = -12; x < WORLD_WIDTH + 12; x += 3) {
      const outside = x < -1 || y < -1 || x >= WORLD_WIDTH || y >= WORLD_HEIGHT;
      if (!outside) continue;
      const n = Math.abs((x * 37 + y * 67 + x * y * 11) % 17);
      const far =
        x < -6 || y < -6 || x >= WORLD_WIDTH + 5 || y >= WORLD_HEIGHT + 5;
      const rise = far ? 0.7 + (n % 4) * 0.65 : 0.2 + (n % 3) * 0.15;
      box(x, y, -0.5, 2.9, 2.9, rise, far ? hill : meadow);
      if (n % 3 === 0) {
        const top = rise - 0.5;
        box(x + 1.25, y + 1.25, top, 0.28, 0.28, 0.7, '#816750');
        box(x + 0.72, y + 0.72, top + 0.45, 1.3, 1.3, 0.65, forest);
        box(x + 0.94, y + 0.94, top + 1.1, 0.86, 0.86, 0.5, forest);
      }
    }
  }
  // Large, layered ridges frame the horizon, rather than a floating tile board.
  for (let i = 0; i < 5; i += 1) {
    const x = -10 + i * 9;
    const y = -12 + (i % 2) * 3;
    const h = 1.5 + ((i * 7) % 4) * 0.9;
    box(x, y, -0.5, 7.8, 5.2, h, hill);
    box(x + 1.1, y + 0.7, h - 0.5, 5.6, 3.8, 1.1, '#a1b7a0');
    box(x + 2.1, y + 1.5, h + 0.6, 3.6, 2.2, 0.7, '#bdcfc3');
  }
  return result;
}
