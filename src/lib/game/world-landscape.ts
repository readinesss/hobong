import type { Block } from './world-voxel.ts';
import { colorOf, type Mesh } from './world-mesh.ts';
import { WORLD_HEIGHT, WORLD_WIDTH } from './world.ts';
import type { Season } from './world-life.ts';

/** Scenic geometry is separate from collision tiles; no save or movement rules change. */
export function landscapeBlocks(season: Season, smooth = false): Block[] {
  const result: Block[] = [];
  const snow = season === 'winter';
  const fall = season === 'autumn';
  const meadow = snow ? '#dce9ec' : fall ? '#c4ad72' : '#91ba77';
  const hill = snow ? '#b8d1d6' : fall ? '#a9a06d' : '#83a776';
  const forest = snow ? '#8eafb2' : fall ? '#aa7850' : '#63936f';
  function box(x: number, y: number, z: number, w: number, d: number, h: number, color: string) {
    result.push({ x, y, z, w, d, h, color });
  }
  // Continuous base and low terraced hills: the play area does not float above the sky.
  if (!smooth) box(-16, -16, -1.1, WORLD_WIDTH + 32, WORLD_HEIGHT + 32, 0.65, meadow);
  for (let y = -16; y < WORLD_HEIGHT + 16; y += 2) {
    for (let x = -16; x < WORLD_WIDTH + 16; x += 2) {
      if (x >= 0 && x < WORLD_WIDTH && y >= 0 && y < WORLD_HEIGHT) continue;
      const edge = Math.max(0, -x, -y, x - WORLD_WIDTH + 2, y - WORLD_HEIGHT + 2);
      const fade = Math.min(1, edge / 13);
      const rolling = 0.5 + 0.25 * Math.sin(x * 0.24 + y * 0.13) + 0.25 * Math.cos(y * 0.23);
      const top = Math.round((fade * rolling * 2.4 - 0.15) * 5) / 5;
      const n = Math.abs((x * 37 + y * 67 + x * y * 11) % 17);
      if (!smooth) box(x, y, -0.45, 2, 2, Math.max(0.05, top + 0.45), edge > 8 ? hill : meadow);
      if (n % 5 === 0 && edge > 2) {
        const trunk = 0.55 + (n % 4) * 0.1;
        const ground = smooth ? landscapeHeight(x + 1, y + 1) - 0.025 : Math.max(-0.4, top);
        box(x + 0.88, y + 0.88, ground, 0.24, 0.24, trunk, '#816750');
        box(x + 0.48, y + 0.48, ground + trunk * 0.65, 1.04, 1.04, 0.53, forest);
        box(x + 0.72, y + 0.72, ground + trunk * 0.65 + 0.53, 0.56, 0.56, 0.43, forest);
      }
    }
  }
  return result;
}

/** Continuous height field with a flat seam at the playable grid boundary. */
export function landscapeHeight(x: number, y: number): number {
  const edge = Math.max(0, -x, -y, x - WORLD_WIDTH, y - WORLD_HEIGHT);
  const fade = Math.min(1, edge / 13);
  const near =
    -0.03 + fade * (0.5 + 0.25 * Math.sin(x * 0.24 + y * 0.13) + 0.25 * Math.cos(y * 0.23)) * 2.4;
  // Keep the original scenery seam and build a continuous ridge beyond the local hills.
  const t = Math.max(0, Math.min(1, (edge - 16) / 19));
  const blend = t * t * (3 - 2 * t);
  const ridge =
    0.45 +
    0.23 * Math.sin(x * 0.12 + y * 0.08) +
    0.18 * Math.cos(y * 0.17 - x * 0.09) +
    0.14 * Math.sin(x * 0.32 + y * 0.25);
  return near + blend * (4 + 13 * ridge);
}

export function landscapeMesh(season: Season): Mesh {
  const out: number[] = [];
  const meadow = colorOf(
    season === 'winter' ? '#dce9ec' : season === 'autumn' ? '#c4ad72' : '#91ba77',
  );
  const hill = colorOf(
    season === 'winter' ? '#b8d1d6' : season === 'autumn' ? '#a9a06d' : '#83a776',
  );
  function vertex(x: number, y: number) {
    const h = landscapeHeight(x, y);
    const dx = landscapeHeight(x + 0.1, y) - landscapeHeight(x - 0.1, y);
    const dy = landscapeHeight(x, y + 0.1) - landscapeHeight(x, y - 0.1);
    const shade = 0.82 + Math.max(0, (dx * 0.3 - dy * 0.25 + 0.2) / Math.hypot(dx, dy, 0.2)) * 0.18;
    const mix = Math.max(0, Math.min(1, h / 2));
    const edge = Math.max(0, -x, -y, x - WORLD_WIDTH, y - WORLD_HEIGHT);
    const haze = Math.max(0, Math.min(1, (edge - 16) / 32));
    const slope = Math.hypot(dx, dy) / 0.2;
    const rock = Math.max(0, Math.min(1, (slope - 0.18) * 1.8));
    const vein = 0.5 + 0.5 * Math.sin(x * 0.63 + y * 0.37 + h * 0.9);
    const alpine = Math.max(0, Math.min(1, (h - 10 + vein * 2) / 6));
    const distant = [0.42, 0.56, 0.64];
    const stone = [0.53, 0.55, 0.53];
    const snow = [0.83, 0.88, 0.9];
    const rgb = meadow.map((v, i) => {
      const local = (v + (hill[i]! - v) * mix) * shade;
      const mineral = stone[i]! + (snow[i]! - stone[i]!) * alpine;
      const textured = local + (mineral * shade - local) * haze * Math.max(rock, alpine);
      return textured + (distant[i]! - textured) * haze * 0.35;
    });
    out.push(x, y, h, ...rgb);
  }
  // Keep nearby geometry at 2m resolution, then stitch to a coarser distant ring.
  for (let y = -16; y < WORLD_HEIGHT + 16; y += 2) {
    for (let x = -16; x < WORLD_WIDTH + 16; x += 2) {
      if (x >= 0 && x < WORLD_WIDTH && y >= 0 && y < WORLD_HEIGHT) continue;
      vertex(x, y);
      vertex(x + 2, y);
      vertex(x, y + 2);
      vertex(x + 2, y);
      vertex(x + 2, y + 2);
      vertex(x, y + 2);
    }
  }
  type Point2 = [number, number];
  const min = -16;
  const maxX = WORLD_WIDTH + 16;
  const maxY = WORLD_HEIGHT + 16;
  function seam(a: Point2, b: Point2) {
    return (
      (a[0] === b[0] &&
        (a[0] === min || a[0] === maxX) &&
        Math.min(a[1], b[1]) >= min &&
        Math.max(a[1], b[1]) <= maxY) ||
      (a[1] === b[1] &&
        (a[1] === min || a[1] === maxY) &&
        Math.min(a[0], b[0]) >= min &&
        Math.max(a[0], b[0]) <= maxX)
    );
  }
  for (let y = -44; y < WORLD_HEIGHT + 44; y += 4) {
    for (let x = -44; x < WORLD_WIDTH + 44; x += 4) {
      if (x >= min && x < maxX && y >= min && y < maxY) continue;
      const corners: Point2[] = [
        [x, y],
        [x + 4, y],
        [x + 4, y + 4],
        [x, y + 4],
      ];
      const rim: Point2[] = [];
      for (let i = 0; i < 4; i += 1) {
        const a = corners[i]!;
        const b = corners[(i + 1) % 4]!;
        rim.push(a);
        if (seam(a, b)) rim.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
      }
      if (rim.length === 4) {
        for (const i of [0, 1, 3, 1, 2, 3]) vertex(...rim[i]!);
      } else {
        // Shared 2m edge samples prevent T-junction cracks between the two LODs.
        for (let i = 0; i < rim.length; i += 1) {
          vertex(x + 2, y + 2);
          vertex(...rim[i]!);
          vertex(...rim[(i + 1) % rim.length]!);
        }
      }
    }
  }
  return Float32Array.from(out);
}
