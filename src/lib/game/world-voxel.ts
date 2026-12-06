import { WORLD_MAP, WORLD_WIDTH, WORLD_HEIGHT, type Point } from './world.ts';
import type { Season, WorldLife } from './world-life.ts';
import { cameraAngle } from './world-controls.ts';

export type Vec3 = { x: number; y: number; z: number };
export type Block = Vec3 & { w: number; d: number; h: number; color: string };
export const VIEW_W = 800;
export const VIEW_H = 480;

export function project(v: Vec3, yaw: number, zoom: number, focus: Point): Vec3 {
  const a = cameraAngle(yaw);
  const x = v.x - focus.x - 0.5;
  const y = v.y - focus.y - 0.5;
  const u = x * Math.cos(a) - y * Math.sin(a);
  const d = x * Math.sin(a) + y * Math.cos(a);
  const unit = (zoom === 1 ? 23 : 31) * zoom;
  return {
    x: VIEW_W / 2 + u * unit,
    y: VIEW_H / 2 + d * unit * 0.56 - v.z * unit,
    z: d === 0 ? 0 : d,
  };
}

export function worldBlocks(
  season: Season,
  life: WorldLife | null,
  resident: Point = { x: 3, y: 4 },
  sculpted = false,
): Block[] {
  const grass = { spring: '#accb83', summer: '#78b86a', autumn: '#d2af68', winter: '#deebeb' }[
    season
  ];
  const leaves = { spring: '#619a64', summer: '#35734c', autumn: '#b76b40', winter: '#a3c6c2' }[
    season
  ];
  const blocks: Block[] = [];
  function box(x: number, y: number, z: number, w: number, d: number, h: number, color: string) {
    blocks.push({ x, y, z, w, d, h, color });
  }
  for (let y = 0; y < WORLD_HEIGHT; y += 1) {
    for (let x = 0; x < WORLD_WIDTH; x += 1) {
      const tile = WORLD_MAP[y]?.[x];
      const water = tile === '~';
      const variation = (x * 19 + y * 31 + x * y * 7) % 13;
      const shades = {
        spring: ['#accb83', '#b0cd86', '#a7c77e'],
        summer: ['#78b86a', '#7cba6d', '#74b467'],
        autumn: ['#d2af68', '#ceab69', '#d7b36e'],
        winter: ['#deebeb', '#dbe9ea', '#e3eded'],
      };
      const color = water
        ? '#72abc5'
        : tile === '='
          ? '#e0c699'
          : (shades[season][variation % 3] ?? grass);
      box(x, y, -0.28, 1, 1, water ? 0.15 : 0.28, color);
      if (tile === '#') {
        if (sculpted || (y === 0 && (x === 1 || x === 2))) continue;
        const h = 0.75 + variation * 0.06;
        const crown = season === 'spring' && variation % 5 === 0 ? '#dfacb5' : leaves;
        box(x + 0.22, y + 0.22, 0.008, 0.63, 0.63, 0.014, '#819b68');
        box(x + 0.41, y + 0.41, 0, 0.18, 0.18, h, '#835d42');
        if (variation % 3 === 0) {
          box(x + 0.07, y + 0.07, h * 0.55, 0.86, 0.86, 0.48, crown);
          box(x + 0.19, y + 0.18, h * 0.55 + 0.48, 0.64, 0.64, 0.4, crown);
          box(x + 0.34, y + 0.33, h * 0.55 + 0.88, 0.34, 0.34, 0.32, crown);
        } else {
          box(x + 0.13, y + 0.17, h * 0.65, 0.74, 0.68, 0.45, crown);
          box(x + 0.03, y + 0.24, h * 0.65 + 0.25, 0.48, 0.51, 0.42, crown);
          box(x + 0.45, y + 0.12, h * 0.65 + 0.22, 0.48, 0.53, 0.42, crown);
          box(x + 0.24, y + 0.24, h * 0.65 + 0.57, 0.51, 0.53, 0.35, crown);
        }
      } else if (tile === '+') {
        box(x, y, 0, 1, 1, 0.16, '#ba9360');
        box(x, y + 0.03, 0.16, 1, 0.08, 0.24, '#795b42');
        box(x, y + 0.89, 0.16, 1, 0.08, 0.24, '#795b42');
      } else if (water) {
        if (sculpted) {
          // Shallow water follows the actual shoreline, not the edges of every tile.
          const shore = (dx: number, dy: number) => {
            const neighbor = WORLD_MAP[y + dy]?.[x + dx];
            return neighbor !== undefined && neighbor !== '~' && neighbor !== '+';
          };
          const band = (bx: number, by: number, w: number, d: number) =>
            box(x + bx, y + by, -0.128, w, d, 0.004, '#8dc9cf');
          if (shore(-1, 0)) band(0.015, 0.12, 0.13, 0.76);
          if (shore(1, 0)) band(0.855, 0.12, 0.13, 0.76);
          if (shore(0, -1)) band(0.16, 0.015, 0.68, 0.13);
          if (shore(0, 1)) band(0.16, 0.855, 0.68, 0.13);
        } else {
          box(x + 0.12, y + 0.21, -0.122, 0.38 + variation * 0.018, 0.035, 0.012, '#acd7df');
          box(x + 0.46, y + 0.73, -0.122, 0.31, 0.028, 0.012, '#8ec4d6');
        }
      } else if (!sculpted && tile === '.' && variation < 6 && season !== 'winter') {
        const flower = ['#f6d9a5', '#f3b8c5', '#f4edce', '#c7b9e3'][variation % 4]!;
        for (let i = 0; i < 2; i += 1) {
          const px = x + 0.14 + i * 0.17;
          const py = y + 0.71 - i * 0.12;
          box(px, py, 0, 0.04, 0.04, 0.13 + i * 0.04, '#688d59');
          box(px - 0.045, py - 0.045, 0.13 + i * 0.04, 0.13, 0.13, 0.045, flower);
        }
      } else if (tile === '=' && variation < 5) {
        box(x + 0.17, y + 0.23, 0.006, 0.12, 0.055, 0.012, '#c9af83');
        box(x + 0.63, y + 0.68, 0.006, 0.09, 0.07, 0.012, '#e9d2a7');
      }
    }
  }
  // Keep the arrival tile unobstructed; the cabin sits behind the player.
  box(1.05, 0.08, 0, 1.55, 0.84, 0.8, '#e9d1a5');
  if (!sculpted) {
    box(0.96, 0.02, 0.8, 1.73, 0.96, 0.19, '#af694c');
    box(1.08, 0.12, 0.99, 1.49, 0.74, 0.18, '#c58359');
    box(1.22, 0.25, 1.17, 1.21, 0.48, 0.17, '#d79b6d');
  }
  box(2.25, 0.25, 1.28, 0.19, 0.19, 0.32, '#9a6f59');
  box(1.6, 0.94, 0.02, 0.28, 0.045, 0.53, '#886148');
  box(1.18, 0.94, 0.36, 0.25, 0.045, 0.25, '#ffe5a1');
  box(2.13, 0.94, 0.36, 0.25, 0.045, 0.25, '#ffe5a1');
  box(1.42, 0.96, 0, 0.65, 0.22, 0.08, '#af9a7b');
  for (const wx of [1.18, 2.13]) {
    box(wx + 0.105, 0.985, 0.36, 0.035, 0.025, 0.25, '#977354');
    box(wx, 0.985, 0.465, 0.25, 0.025, 0.035, '#977354');
  }
  box(1.83, 0.99, 0.27, 0.045, 0.025, 0.045, '#e5c579');
  const decor = life?.decoration ?? 'plain';
  if (decor === 'lantern') {
    box(2.68, 0.7, 0, 0.1, 0.1, 0.75, '#926b46');
    box(2.57, 0.59, 0.75, 0.32, 0.32, 0.27, '#ffdc7a');
    box(2.53, 0.55, 1.02, 0.4, 0.4, 0.09, '#936647');
  } else if (decor === 'flowers') {
    box(2.5, 0.68, 0, 0.43, 0.32, 0.17, '#ad8060');
    for (let i = 0; i < 3; i += 1) {
      box(2.53 + i * 0.12, 0.79, 0.17, 0.05, 0.05, 0.16, '#5c9657');
      box(2.49 + i * 0.12, 0.75, 0.33, 0.13, 0.13, 0.1, '#ef9db5');
    }
  } else if (decor === 'books') {
    box(2.53, 0.61, 0, 0.4, 0.35, 0.4, '#906f4b');
    box(2.56, 0.64, 0.4, 0.13, 0.26, 0.1, '#87a9d1');
    box(2.7, 0.64, 0.4, 0.17, 0.26, 0.07, '#c78772');
  }
  for (let i = 0; i < 3; i += 1) {
    box(5.12 + i * 0.26, 2.15, 0, 0.17, 0.7, 0.14, '#926d4a');
    if (life?.garden && life.garden !== 'empty') {
      box(5.16 + i * 0.26, 2.38, 0.14, 0.12, 0.12, 0.22, '#4a8854');
      if (life.garden === 'bloom') {
        box(5.1 + i * 0.26, 2.32, 0.36, 0.24, 0.24, 0.16, '#f1a8c1');
      }
    }
  }
  const { x: rx, y: ry } = resident;
  if (!sculpted) {
    box(rx + 0.1, ry + 0.03, 0, 0.35, 0.32, 0.43, '#d6b16e');
    box(rx + 0.04, ry + 0.02, 0.43, 0.46, 0.43, 0.34, '#d8c896');
    box(rx + 0.09, ry + 0.04, 0.77, 0.36, 0.34, 0.12, '#7eae76');
    box(rx + 0.12, ry + 0.44, 0.55, 0.07, 0.03, 0.08, '#654936');
    box(rx + 0.34, ry + 0.44, 0.55, 0.07, 0.03, 0.08, '#654936');
  }
  box(10.28, 6.28, 0, 0.44, 0.44, 0.65, '#9d8dc1');
  box(10.35, 6.35, 0.65, 0.3, 0.3, 0.2, '#ffdb76');
  // The fallback keeps its original block landmarks; WebGL uses landmarkMesh.
  if (!sculpted) {
    box(4.14, 13.14, 0, 0.72, 0.72, 0.18, '#b68c62');
    box(4.35, 13.35, 0.18, 0.3, 0.3, 0.9, '#815c41');
    box(4.05, 13.05, 0.9, 0.9, 0.9, 0.55, leaves);
    box(13.1, 8.1, 0, 0.8, 0.8, 0.2, '#c8b39b');
    box(13.3, 8.3, 0.2, 0.4, 0.4, 1, '#e8cd9b');
    box(13.2, 8.2, 1.2, 0.6, 0.6, 0.2, '#f9d67b');
    box(20.1, 12.1, 0, 0.8, 0.8, 0.18, '#b8b4d2');
    box(20.3, 12.3, 0.18, 0.4, 0.4, 0.85, '#9a8bc4');
    box(20.25, 12.25, 1.03, 0.5, 0.5, 0.18, '#ffe7a3');
  }
  return blocks;
}

export type Face = { points: Vec3[]; depth: number; color: string; shade: number };
export function blockFaces(block: Block, yaw: number, zoom: number, focus: Point): Face[] {
  const { x, y, z, w, d, h, color } = block;
  const corners = [
    { x, y, z },
    { x: x + w, y, z },
    { x: x + w, y: y + d, z },
    { x, y: y + d, z },
    { x, y, z: z + h },
    { x: x + w, y, z: z + h },
    { x: x + w, y: y + d, z: z + h },
    { x, y: y + d, z: z + h },
  ].map((v) => project(v, yaw, zoom, focus));
  const sides = [
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
  ];
  const a = cameraAngle(yaw);
  const visible = [Math.cos(a) < 0, Math.sin(a) > 0, Math.cos(a) > 0, Math.sin(a) < 0];
  function face(indices: number[], shade: number): Face {
    const points = indices.map((i) => corners[i]!);
    return {
      points,
      depth: points.reduce((sum, p) => sum + p.z, 0) / points.length,
      color,
      shade,
    };
  }
  return [
    ...sides.filter((_, i) => visible[i]).map((side, i) => face(side, 0.14 + i * 0.1)),
    face([4, 5, 6, 7], 0),
  ];
}
