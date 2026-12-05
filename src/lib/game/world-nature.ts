import { WORLD_MAP, WORLD_WIDTH, WORLD_HEIGHT } from './world.ts';
import type { Season } from './world-life.ts';
import { colorOf, type Mesh } from './world-mesh.ts';

type V = [number, number, number];

/** Explicit low-poly natural geometry; the collision grid remains unchanged. */
export function natureMesh(season: Season): Mesh {
  const out: number[] = [];
  function triangle(a: V, b: V, c: V, rgb: V) {
    const u = b.map((v, i) => v - a[i]!) as V;
    const v = c.map((v, i) => v - a[i]!) as V;
    const n: V = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const light =
      0.68 +
      0.32 * Math.max(0, (-n[0] * 0.4 + n[1] * 0.32 + n[2] * 0.85) / (Math.hypot(...n) || 1));
    for (const p of [a, b, c]) out.push(...p, ...rgb.map((v) => v * light));
  }
  function rings(cx: number, cy: number, z: number, profile: readonly V[], hex: string, sides = 7) {
    const rgb = colorOf(hex);
    function at(row: number, col: number): V {
      const [rx, ry, h] = profile[row]!;
      const a = (col / sides) * Math.PI * 2 + row * 0.16;
      return [cx + rx * Math.cos(a), cy + ry * Math.sin(a), z + h];
    }
    for (let row = 0; row < profile.length - 1; row += 1) {
      for (let col = 0; col < sides; col += 1) {
        const a = at(row, col);
        const b = at(row, col + 1);
        const c = at(row + 1, col);
        const d = at(row + 1, col + 1);
        if (profile[row]![0] > 0) triangle(a, b, c, rgb);
        if (profile[row + 1]![0] > 0) triangle(b, d, c, rgb);
      }
    }
  }
  const leaves = {
    spring: ['#5e9963', '#83b477', '#dca8b4'],
    summer: ['#397950', '#59995a', '#6aa75e'],
    autumn: ['#d39b52', '#b76b42', '#d7ad63'],
    winter: ['#88b4b0', '#a9c9c6', '#e0edeb'],
  }[season];
  for (let y = 0; y < WORLD_HEIGHT; y += 1) {
    for (let x = 0; x < WORLD_WIDTH; x += 1) {
      const tile = WORLD_MAP[y]?.[x];
      const seed = (x * 19 + y * 31 + x * y * 7) % 13;
      if (tile === '.' && seed % 3 === 0 && season !== 'winter') {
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
      if (tile === '.' && seed === 11) {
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
      if (tile !== '#' || (y === 0 && (x === 1 || x === 2))) continue;
      const h = 0.68 + seed * 0.045;
      const cx = x + 0.5;
      const cy = y + 0.5;
      rings(
        cx,
        cy,
        0,
        [
          [0, 0, 0],
          [0.13, 0.13, 0.01],
          [0.075, 0.075, h],
          [0, 0, h + 0.02],
        ],
        '#846347',
      );
      const crown = leaves[seed % 3]!;
      if (seed % 3 === 0) {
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
            crown,
          );
        }
      } else {
        for (const [dx, dy, s] of [
          [0, 0, 1],
          [-0.18, 0.1, 0.67],
          [0.15, -0.12, 0.72],
        ]) {
          const radius = 0.36 * s!;
          rings(
            cx + dx!,
            cy + dy!,
            h * 0.55,
            [
              [0, 0, 0],
              [radius * 0.8, radius * 0.8, 0.11],
              [radius, radius, 0.36],
              [radius * 0.7, radius * 0.7, 0.62],
              [0, 0, 0.78],
            ],
            crown,
          );
        }
      }
    }
  }
  return Float32Array.from(out);
}
