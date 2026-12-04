import { WORLD_MAP, WORLD_WIDTH, WORLD_HEIGHT, type Point } from './world.ts';
import type { Season, WorldLife } from './world-life.ts';

export type Vec3 = { x: number; y: number; z: number };
export type Block = Vec3 & { w: number; d: number; h: number; color: string };
export const VIEW_W = 800;
export const VIEW_H = 480;

export function project(v: Vec3, yaw: number, zoom: number, focus: Point): Vec3 {
  const a = ((yaw % 4) * Math.PI) / 2 + Math.PI / 4;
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

export function worldBlocks(season: Season, life: WorldLife | null): Block[] {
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
      const color = water ? '#72abc5' : tile === '=' ? '#e0c699' : grass;
      const variation = (x * 19 + y * 31) % 7;
      box(x, y, -0.28, 1, 1, water ? 0.15 : 0.28, color);
      if (tile === '#') {
        if (y === 0 && (x === 1 || x === 2)) continue;
        box(x + 0.4, y + 0.4, 0, 0.2, 0.2, 0.8, '#835d42');
        box(x + 0.12, y + 0.12, 0.5, 0.76, 0.76, 0.65, leaves);
        box(x + 0.29, y + 0.29, 1.15, 0.42, 0.42, 0.36 + variation * 0.04, leaves);
      } else if (tile === '+') {
        box(x, y, 0, 1, 1, 0.16, '#ba9360');
        box(x, y + 0.03, 0.16, 1, 0.08, 0.24, '#795b42');
        box(x, y + 0.89, 0.16, 1, 0.08, 0.24, '#795b42');
      } else if (water && variation < 3) {
        box(x + 0.2, y + 0.35, -0.11, 0.48, 0.055, 0.015, '#acd7df');
      } else if (tile === '.' && variation < 3) {
        box(x + 0.15, y + 0.78, 0, 0.08, 0.08, 0.13, '#688d59');
        box(x + 0.1, y + 0.73, 0.13, 0.18, 0.18, 0.06, '#f6d9a5');
      }
    }
  }
  // Keep the arrival tile unobstructed; the cabin sits behind the player.
  box(1.05, 0.08, 0, 1.55, 0.84, 0.8, '#e9d1a5');
  box(0.96, 0.02, 0.8, 1.73, 0.96, 0.19, '#af694c');
  box(1.08, 0.12, 0.99, 1.49, 0.74, 0.18, '#c58359');
  box(1.22, 0.25, 1.17, 1.21, 0.48, 0.17, '#d79b6d');
  box(2.25, 0.25, 1.28, 0.19, 0.19, 0.32, '#9a6f59');
  box(1.6, 0.94, 0.02, 0.28, 0.045, 0.53, '#886148');
  box(1.18, 0.94, 0.36, 0.25, 0.045, 0.25, '#ffe5a1');
  box(2.13, 0.94, 0.36, 0.25, 0.045, 0.25, '#ffe5a1');
  box(1.42, 0.96, 0, 0.65, 0.22, 0.08, '#af9a7b');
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
  box(3.1, 4.03, 0, 0.35, 0.32, 0.43, '#d6b16e');
  box(3.04, 4.02, 0.43, 0.46, 0.43, 0.34, '#d8c896');
  box(3.09, 4.04, 0.77, 0.36, 0.34, 0.12, '#7eae76');
  box(3.12, 4.44, 0.55, 0.07, 0.03, 0.08, '#654936');
  box(3.34, 4.44, 0.55, 0.07, 0.03, 0.08, '#654936');
  box(10.28, 6.28, 0, 0.44, 0.44, 0.65, '#9d8dc1');
  box(10.35, 6.35, 0.65, 0.3, 0.3, 0.2, '#ffdb76');
  // Scenic destinations: distinct silhouettes, visible without map labels.
  box(4.14, 13.14, 0, 0.72, 0.72, 0.18, '#b68c62');
  box(4.35, 13.35, 0.18, 0.3, 0.3, 0.9, '#815c41');
  box(4.05, 13.05, 0.9, 0.9, 0.9, 0.55, leaves);
  box(13.1, 8.1, 0, 0.8, 0.8, 0.2, '#c8b39b');
  box(13.3, 8.3, 0.2, 0.4, 0.4, 1, '#e8cd9b');
  box(13.2, 8.2, 1.2, 0.6, 0.6, 0.2, '#f9d67b');
  box(20.1, 12.1, 0, 0.8, 0.8, 0.18, '#b8b4d2');
  box(20.3, 12.3, 0.18, 0.4, 0.4, 0.85, '#9a8bc4');
  box(20.25, 12.25, 1.03, 0.5, 0.5, 0.18, '#ffe7a3');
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
  const a = ((yaw % 4) * Math.PI) / 2 + Math.PI / 4;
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
