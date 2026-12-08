import { BRANCH_SITES, landscapeHeight, MOUNTAIN_SITES } from '../../world/core/landing-sites.ts';
import { cabinMesh, combineMeshes, landmarkMesh } from './world-architecture.ts';
import { landscapeMesh, scenicTreeMesh } from './world-landscape.ts';
import type { Season, WorldLife } from './world-life.ts';
import { colorOf, meshBlocks, type Mesh } from './world-mesh.ts';
import { WORLD_HEIGHT, WORLD_MAP, WORLD_WIDTH } from './world.ts';
import { worldBlocks, type Block } from './world-voxel.ts';

type V = [number, number, number];
const GRASS = {
  spring: '#accb83',
  summer: '#78b86a',
  autumn: '#d2af68',
  winter: '#deebeb',
} as const;
const tileAt = (x: number, y: number) => WORLD_MAP[y]?.[x];
const surfaceZ = (tile: string | undefined) => (tile === '~' ? -0.13 : 0);

/** Render the actual exposed ground rather than 960 six-sided buried cubes.
 * Heights stay exactly at the collision surface; the color field is continuous. */
export function groundMesh(season: Season): Mesh {
  const out: number[] = [];
  const grass = colorOf(GRASS[season]);
  const path = colorOf('#e0c699');
  const water = colorOf('#72abc5');
  function color(x: number, y: number, tile: string | undefined, blend: number): V {
    const patch =
      0.97 + Math.sin(x * 0.48 + y * 0.21) * 0.035 + Math.sin(y * 0.62 - x * 0.31) * 0.025;
    const green = grass.map((v) => Math.min(1, v * patch)) as V;
    if (tile === '~') {
      const shallow = 0.97 + Math.sin(x * 0.77 + y * 0.65) * 0.03;
      return water.map((v) => v * shallow) as V;
    }
    return green.map((v, i) => v + (path[i]! - v) * blend) as V;
  }
  function push(p: V, rgb: V) {
    out.push(...p, ...rgb);
  }
  // All tiles meeting at a shared land vertex use the same path fraction.
  function pathBlend(x: number, y: number) {
    let paths = 0;
    let land = 0;
    for (const dy of [-1, 0]) {
      for (const dx of [-1, 0]) {
        const t = tileAt(x + dx, y + dy);
        if (t === undefined || t === '~') continue;
        land += 1;
        if (t === '=' || t === '+') paths += 1;
      }
    }
    return land === 0 ? 0 : paths / land;
  }
  for (let y = 0; y < WORLD_HEIGHT; y += 1) {
    for (let x = 0; x < WORLD_WIDTH; x += 1) {
      const tile = tileAt(x, y);
      const z = surfaceZ(tile);
      const corners: V[] = [
        [x, y, z],
        [x + 1, y, z],
        [x + 1, y + 1, z],
        [x, y + 1, z],
      ];
      const colors = corners.map((p) => color(p[0], p[1], tile, pathBlend(p[0], p[1])));
      if (tile === '~') {
        for (const i of [0, 1, 2, 0, 2, 3]) push(corners[i]!, colors[i]!);
      } else {
        const center: V = [x + 0.5, y + 0.5, z];
        const central = color(center[0], center[1], tile, tile === '=' || tile === '+' ? 1 : 0);
        for (let i = 0; i < 4; i += 1) {
          const next = (i + 1) % 4;
          push(center, central);
          push(corners[i]!, colors[i]!);
          push(corners[next]!, colors[next]!);
        }
      }
      // Only exposed banks and the outer edge need vertical faces.
      const neighbors = [tileAt(x, y - 1), tileAt(x + 1, y), tileAt(x, y + 1), tileAt(x - 1, y)];
      for (let i = 0; i < 4; i += 1) {
        const neighbor = neighbors[i];
        const lower = neighbor === undefined ? -0.28 : surfaceZ(neighbor);
        if (lower >= z) continue;
        const a = corners[i]!;
        const b = corners[(i + 1) % 4]!;
        const c: V = [b[0], b[1], lower];
        const d: V = [a[0], a[1], lower];
        const soil = colorOf('#9b8a65').map((v) => v * 0.84) as V;
        for (const p of [a, d, b, b, d, c]) push(p, soil);
      }
    }
  }
  return Float32Array.from(out);
}

function isBaseTile(block: Block) {
  return block.z === -0.28 && block.w === 1 && block.d === 1;
}

/** The game and performance harness must use precisely the same scenic geometry. */
export function worldSceneTerrain(season: Season, life: WorldLife | null): Mesh {
  return combineMeshes(
    groundMesh(season),
    meshBlocks(worldBlocks(season, life, undefined, true).filter((block) => !isBaseTile(block))),
    landscapeMesh(season),
    scenicTreeMesh(season),
    cabinMesh(season),
    landmarkMesh(season),
    landingSiteMesh(),
  );
}

/** Retain just the last scene mesh; unrelated fishing/greeting changes must not
 * rebuild terrain or invalidate the renderer's static shadow map. */
export function createTerrainMemo() {
  let previous = '';
  let mesh: Mesh;
  return (season: Season, life: WorldLife | null): Mesh => {
    const key = season + ':' + (life?.decoration ?? 'plain') + ':' + (life?.garden ?? 'empty');
    if (key !== previous) {
      mesh = worldSceneTerrain(season, life);
      previous = key;
    }
    return mesh;
  };
}

/** Branch tops and ridge rock tops are the exact contact plane in the simulation. */
export function landingSiteMesh(): Mesh {
  const out: number[] = [];
  function tri(a: V, b: V, c: V, hex: string, shade = 1) {
    const rgb = colorOf(hex).map((v) => v * shade);
    for (const p of [a, b, c]) out.push(...p, ...rgb);
  }
  for (const site of BRANCH_SITES) {
    const x = site.x + 0.5;
    const y = site.y + 0.5;
    const trunk = site.tree!.x + 0.5;
    // Octagonal tapered wooden cross section; the top is a real flat grip surface.
    const shape = [
      [-0.25, 0],
      [0.25, 0],
      [0.36, -0.08],
      [0.36, -0.23],
      [0.23, -0.31],
      [-0.23, -0.31],
      [-0.36, -0.23],
      [-0.36, -0.08],
    ];
    const ring = (px: number, scale: number): V[] =>
      shape.map(([dy, dz]) => [px, y + dy! * scale, site.top + dz! * scale]);
    const a = ring(x - 0.42, 1),
      b = ring(trunk + 0.12, 1.25);
    for (let j = 0; j < a.length; j += 1) {
      const k = (j + 1) % a.length;
      const tint = j === 0 ? 1 : j === 1 || j === 7 ? 0.88 : 0.73;
      tri(a[j]!, a[k]!, b[j]!, '#91704c', tint);
      tri(a[k]!, b[k]!, b[j]!, '#91704c', tint);
      tri([x - 0.42, y, site.top - 0.14], a[k]!, a[j]!, '#b08a5e', 0.95);
    }
  }
  for (const site of MOUNTAIN_SITES) {
    const x = site.x + 0.5,
      y = site.y + 0.5;
    const ring = (j: number, r: number, z: number): V => [
      x + Math.cos((j * Math.PI) / 4) * r,
      y + Math.sin((j * Math.PI) / 4) * r,
      z,
    ];
    // Broaden the irregular shoulder downwards, leaving the summit contact plane unchanged.
    const shoulder = (j: number): V => {
      const i = j % 8;
      const radius = 1.9 + 0.12 * Math.sin(i * 2.4 + x);
      const height = site.top - 4.6 - 0.12 * Math.cos(i * 1.7);
      return ring(j, radius, height);
    };
    // Bury the skirt in the actual far terrain grid, without enlarging the flat contact plane.
    const skirt = (j: number): V => {
      const i = j % 8;
      const p = ring(j, 2.7 + 0.55 * Math.sin(i * 2.4 + x), 0);
      const gx = Math.floor(p[0] / 8) * 8;
      const gy = Math.floor(p[1] / 8) * 8;
      p[2] =
        Math.min(
          site.top - 4.9,
          landscapeHeight(gx, gy),
          landscapeHeight(gx + 8, gy),
          landscapeHeight(gx, gy + 8),
          landscapeHeight(gx + 8, gy + 8),
        ) - 0.2;
      return p;
    };
    for (let j = 0; j < 8; j += 1) {
      const a = ring(j, 0.9, site.top),
        b = ring(j + 1, 0.9, site.top);
      const c = shoulder(j),
        d = shoulder(j + 1);
      const e = skirt(j);
      const f = skirt(j + 1);
      tri([x, y, site.top], a, b, '#90988d', 0.96 + (j % 3) * 0.02);
      tri(a, c, b, '#788078', 0.88 + (j % 3) * 0.04);
      tri(b, c, d, '#788078', 0.88 + (j % 3) * 0.04);
      tri(c, e, d, '#778670', 0.88 + (j % 3) * 0.04);
      tri(d, e, f, '#778670', 0.88 + (j % 3) * 0.04);
    }
  }
  return Float32Array.from(out);
}
