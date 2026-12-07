import { BRANCH_SITES, MOUNTAIN_SITES } from '../../world/core/landing-sites.ts';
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

/** Branch tops and ridge rock tops are the exact contact plane in the simulation. */
export function landingSiteMesh(): Mesh {
  const blocks: Block[] = [];
  for (const site of BRANCH_SITES) {
    const x = site.x + 0.5;
    const y = site.y + 0.5;
    const trunk = site.tree!.x + 0.5;
    blocks.push({ x: x - 0.38, y: y - 0.26, z: site.top - 0.24, w: trunk-x+0.44, d: 0.52, h: 0.24, color: '#856345' });
    blocks.push({ x: x + 0.28, y: y - 0.11, z: site.top - 0.52, w: trunk-x-0.12, d: 0.22, h: 0.28, color: '#78563d' });
  }
  for (const site of MOUNTAIN_SITES) {
    blocks.push({ x: site.x - 0.3, y: site.y - 0.3, z: site.top - 2.5, w: 1.6, d: 1.6, h: 2.5, color: '#777e76' });
  }
  return meshBlocks(blocks);
}
