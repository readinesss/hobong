import { matureTree, TREE_SCALE } from '../../world/core/landing-sites.ts';
import { PLACES, WORLD_MAP, WORLD_WIDTH, WORLD_HEIGHT } from './world.ts';
import type { Season } from './world-life.ts';
import { colorOf, type Mesh } from './world-mesh.ts';

type V = [number, number, number];
type Pair = [number, number];

/** Deterministic clumps on grass beside water, never paths or landmark tiles. */
export function reedSites(x: number, y: number): Pair[] {
  if (WORLD_MAP[y]?.[x] !== '.' || PLACES.some((p) => p.x === x && p.y === y)) return [];
  const sites: Pair[] = [];
  for (const [dx, dy] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const) {
    if (WORLD_MAP[y + dy]?.[x + dx] !== '~') continue;
    sites.push([x + 0.5 + dx * 0.35, y + 0.5 + dy * 0.35]);
  }
  return sites;
}

/** Stable wildflower patches on open grass, absent in winter and clear of landmarks. */
export function flowerSites(x: number, y: number, season: Season): Pair[] {
  if (
    season === 'winter' ||
    WORLD_MAP[y]?.[x] !== '.' ||
    PLACES.some((p) => p.x === x && p.y === y) ||
    (x * 11 + y * 7 + x * y * 3) % (x >= 40 || y >= 24 ? 31 : 17) !== 2
  )
    return [];
  return [
    [x + 0.32, y + 0.39],
    [x + 0.66, y + 0.63],
  ];
}

/** Explicit low-poly natural geometry; the collision grid remains unchanged. */
export function natureMesh(season: Season): Mesh {
  return natureChunkMesh(season, { x: 0, y: 0, width: WORLD_WIDTH, height: WORLD_HEIGHT });
}

export function natureChunkMesh(
  season: Season,
  bounds: { x: number; y: number; width: number; height: number },
  distant = false,
): Mesh {
  const out: number[] = [];
  let detailLimit = 7;
  function triangle(a: V, b: V, c: V, rgb: V) {
    const u = b.map((v, i) => v - a[i]!) as V;
    const v = c.map((v, i) => v - a[i]!) as V;
    const n: V = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const light =
      0.68 +
      0.32 * Math.max(0, (-n[0] * 0.4 + n[1] * 0.32 + n[2] * 0.85) / (Math.hypot(...n) || 1));
    for (const p of [a, b, c]) out.push(...p, ...rgb.map((v) => v * light));
  }
  function rings(
    cx: number,
    cy: number,
    z: number,
    profile: readonly V[],
    hex: string,
    sides = 7,
    lean: Pair = [0, 0],
    crown = false,
  ) {
    const rgb = colorOf(hex);
    sides = Math.min(sides, distant ? 4 : detailLimit);
    function at(row: number, col: number): V {
      const [rx, ry, h] = profile[row]!;
      const a = (col / sides) * Math.PI * 2 + row * 0.16;
      const t = h / (profile[profile.length - 1]![2] || 1);
      return [cx + rx * Math.cos(a) + lean[0] * t, cy + ry * Math.sin(a) + lean[1] * t, z + h];
    }
    for (let row = 0; row < profile.length - 1; row += 1) {
      for (let col = 0; col < sides; col += 1) {
        const a = at(row, col);
        const b = at(row, col + 1);
        const c = at(row + 1, col);
        const d = at(row + 1, col + 1);
        const height = (row + 0.5) / (profile.length - 1);
        const tint = crown
          ? (rgb.map((v, i) =>
              Math.min(1, v * (0.86 + height * 0.24) + height * (i === 0 ? 0.05 : 0.02)),
            ) as V)
          : rgb;
        if (profile[row]![0] > 0) triangle(a, b, c, tint);
        if (profile[row + 1]![0] > 0) triangle(b, d, c, tint);
      }
    }
  }
  const leaves = {
    spring: ['#5e9963', '#83b477', '#dca8b4'],
    summer: ['#397950', '#59995a', '#6aa75e'],
    autumn: ['#d39b52', '#b76b42', '#d7ad63'],
    winter: ['#88b4b0', '#a9c9c6', '#e0edeb'],
  }[season];
  for (let y = bounds.y; y < Math.min(WORLD_HEIGHT, bounds.y + bounds.height); y += 1) {
    for (let x = bounds.x; x < Math.min(WORLD_WIDTH, bounds.x + bounds.width); x += 1) {
      detailLimit = x >= 40 || y >= 24 ? 5 : 7;
      const tile = WORLD_MAP[y]?.[x];
      const seed = (x * 19 + y * 31 + x * y * 7) % 13;
      if (!distant && tile === '.' && seed % 3 === 0 && season !== 'winter') {
        const grass = colorOf(season === 'autumn' ? '#aeaa63' : '#6f9c58');
        for (let i = 0; i < 4; i += 1) {
          const gx = x + 0.13 + ((seed * 7 + i * 19) % 73) / 100;
          const gy = y + 0.13 + ((seed * 11 + i * 23) % 73) / 100;
          const h = 0.11 + ((seed + i * 3) % 7) * 0.018;
          for (let j = 0; j < 3; j += 1) {
            const a = (j * Math.PI * 2) / 3 + seed;
            const dx = Math.cos(a) * 0.034;
            const dy = Math.sin(a) * 0.034;
            triangle(
              [gx - dx, gy - dy, 0],
              [gx + dx, gy + dy, 0],
              [gx + dy * 2, gy - dx * 2, h],
              grass,
            );
          }
        }
      }
      const flowers = distant ? [] : flowerSites(x, y, season);
      if (flowers.length) {
        const stem = colorOf('#60884b');
        const petal = colorOf(
          season === 'spring' ? '#f2b4cc' : season === 'summer' ? '#f8d879' : '#df9960',
        );
        const pollen = colorOf('#f6d690');
        for (const [i, [fx, fy]] of flowers.entries()) {
          const h = 0.16 + i * 0.035;
          triangle([fx - 0.012, fy, 0], [fx + 0.012, fy, 0], [fx, fy, h], stem);
          triangle([fx, fy - 0.012, 0], [fx, fy + 0.012, 0], [fx, fy, h], stem);
          for (let j = 0; j < 5; j += 1) {
            const a = (j * Math.PI * 2) / 5 + seed;
            const dx = Math.cos(a);
            const dy = Math.sin(a);
            triangle(
              [fx - dy * 0.022, fy + dx * 0.022, h],
              [fx + dy * 0.022, fy - dx * 0.022, h],
              [fx + dx * 0.061, fy + dy * 0.061, h + 0.019],
              petal,
            );
          }
          rings(
            fx,
            fy,
            h,
            [
              [0.019, 0.019, 0],
              [0, 0, 0.026],
            ],
            '#f6d690',
            5,
          );
          triangle(
            [fx - 0.015, fy - 0.015, h + 0.012],
            [fx + 0.015, fy - 0.015, h + 0.012],
            [fx, fy + 0.018, h + 0.022],
            pollen,
          );
        }
      }
      if (!distant && tile === '.' && seed === 11) {
        rings(
          x + 0.78,
          y + 0.22,
          0,
          [
            [0, 0, 0],
            [0.13, 0.1, 0.02],
            [0.1, 0.08, 0.09],
            [0, 0, 0.13],
          ],
          season === 'winter' ? '#c3d6d6' : '#9b9e8a',
          5,
        );
      }
      if (!distant && season !== 'winter') {
        const reed = colorOf(season === 'autumn' ? '#9e9b51' : '#648b4c');
        for (const [rx, ry] of reedSites(x, y)) {
          for (let i = 0; i < 5; i += 1) {
            const a = i * 2.4 + seed;
            const dx = Math.cos(a) * 0.04;
            const dy = Math.sin(a) * 0.04;
            const h = 0.32 + ((seed + i * 3) % 7) * 0.026;
            triangle(
              [rx + dx - 0.018, ry + dy, 0],
              [rx + dx + 0.018, ry + dy, 0],
              [rx + dx * 3, ry + dy * 3, h],
              reed,
            );
            triangle(
              [rx + dx, ry + dy - 0.018, 0],
              [rx + dx, ry + dy + 0.018, 0],
              [rx + dx * 3, ry + dy * 3, h],
              reed,
            );
          }
        }
      }
      if (tile !== '#' || (y === 0 && (x === 1 || x === 2))) continue;
      const treeStart = out.length;
      const h = 0.68 + seed * 0.045;
      const cx = x + 0.5;
      const cy = y + 0.5;
      const lean: Pair = [((seed % 5) - 2) * 0.027, (((seed * 3) % 5) - 2) * 0.027];
      const conifer = seed % 3 === 0;
      const birch = !conifer && seed % 4 === 1;
      rings(
        cx,
        cy,
        0,
        [
          [0, 0, 0],
          [0.16, 0.15, 0.01],
          [0.09, 0.085, 0.18],
          [0.055, 0.06, h],
          [0, 0, h + 0.02],
        ],
        birch ? '#c4b9a2' : '#846347',
        7,
        lean,
      );
      const crown = leaves[seed % 3]!;
      if (conifer) {
        for (let tier = 0; tier < 3; tier += 1) {
          const radius = 0.49 - tier * 0.1;
          rings(
            cx,
            cy,
            h * 0.55 + tier * 0.28,
            [
              [0, 0, 0],
              [radius, radius, 0.055],
              [radius * 0.7, radius * 0.7, 0.22],
              [0, 0, 0.58],
            ],
            leaves[(seed + tier) % 3]!,
            7,
            lean,
            true,
          );
        }
      } else {
        const crowns = distant
          ? [[0, 0, 1.28]]
          : [
              [0, 0, 1],
              [-0.18, 0.1, 0.67],
              [0.15, -0.12, 0.72],
            ];
        for (const [dx, dy, s] of crowns) {
          const radius = (birch ? 0.29 : 0.36) * s!;
          const vertical = birch ? 1.14 : 1;
          rings(
            cx + dx! + lean[0],
            cy + dy! + lean[1],
            h * 0.55 + (birch ? 0.13 : 0),
            [
              [0, 0, 0],
              [radius * 0.8, radius * 0.8, 0.11 * vertical],
              [radius, radius * (birch ? 0.8 : 1), 0.36 * vertical],
              [radius * 0.7, radius * 0.7, 0.62 * vertical],
              [0, 0, 0.78 * vertical],
            ],
            crown,
            7,
            lean,
            true,
          );
        }
      }
      if (matureTree(x, y)) {
        for (let i = treeStart; i < out.length; i += 6) {
          out[i] = cx + (out[i]! - cx) * 1.25;
          out[i + 1] = cy + (out[i + 1]! - cy) * 1.25;
          out[i + 2] = out[i + 2]! * TREE_SCALE;
        }
      }
    }
  }
  return Float32Array.from(out);
}
