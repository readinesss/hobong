import type { Season } from './world-life.ts';
import { colorOf, meshBlocks, type Mesh } from './world-mesh.ts';
import type { Block } from './world-voxel.ts';

type V = [number, number, number];

/** Static sloped cabin roof and gable walls, independent of the tree-wind batch. */
export function cabinMesh(season: Season): Mesh {
  const out: number[] = [];
  function tri(a: V, b: V, c: V, hex: string, shade = 1) {
    const rgb = colorOf(hex).map((v) => v * shade);
    for (const p of [a, b, c]) out.push(...p, ...rgb);
  }
  function quad(a: V, b: V, c: V, d: V, hex: string, shade = 1) {
    tri(a, b, c, hex, shade);
    tri(a, c, d, hex, shade);
  }
  const x0 = 0.95;
  const x1 = 2.7;
  const y0 = -0.035;
  const y1 = 1.01;
  const mid = (y0 + y1) / 2;
  const eave = 0.81;
  const ridge = 1.43;
  const wall = '#e9d1a5';
  tri([1.05, 0.08, eave], [1.05, 0.92, eave], [1.05, mid, ridge], wall, 0.85);
  tri([2.6, 0.08, eave], [2.6, mid, ridge], [2.6, 0.92, eave], wall);
  const roof = season === 'winter' ? ['#e6eef0', '#d2e0e3'] : ['#b77d62', '#c68b68'];
  for (let i = 0; i < 9; i += 1) {
    const a = x0 + ((x1 - x0) * i) / 9;
    const b = x0 + ((x1 - x0) * (i + 1)) / 9;
    const color = roof[i % 2]!;
    quad([a, y0, eave], [b, y0, eave], [b, mid, ridge], [a, mid, ridge], color, 0.86);
    quad([a, mid, ridge], [b, mid, ridge], [b, y1, eave], [a, y1, eave], color);
  }
  const trim = '#8d6049';
  quad([x0, y0, eave - 0.07], [x1, y0, eave - 0.07], [x1, y0, eave], [x0, y0, eave], trim);
  quad([x0, y1, eave], [x1, y1, eave], [x1, y1, eave - 0.07], [x0, y1, eave - 0.07], trim);
  return Float32Array.from(out);
}

/** Landmark shelters with open centers; no collision or destination IDs change. */
export function landmarkMesh(season: Season): Mesh {
  const out: number[] = [];
  const blocks: Block[] = [];
  function box(x: number, y: number, z: number, w: number, d: number, h: number, color: string) {
    blocks.push({ x, y, z, w, d, h, color });
  }
  function tri(a: V, b: V, c: V, hex: string, shade = 1) {
    const rgb = colorOf(hex).map((value) => value * shade);
    for (const p of [a, b, c]) out.push(...p, ...rgb);
  }
  function pavilion(
    x: number,
    y: number,
    roof: string,
    trim: string,
    floor: string,
    height: number,
  ) {
    box(x + 0.08, y + 0.08, 0, 0.84, 0.84, 0.035, floor);
    for (const dx of [0.13, 0.79]) {
      for (const dy of [0.13, 0.79]) {
        box(x + dx, y + dy, 0.03, 0.08, 0.08, 1.52, '#85694d');
        box(x + dx - 0.018, y + dy - 0.018, 0.03, 0.116, 0.116, 0.12, floor);
      }
    }
    const points: V[] = [
      [x + 0.01, y + 0.01, 1.56],
      [x + 0.99, y + 0.01, 1.56],
      [x + 0.99, y + 0.99, 1.56],
      [x + 0.01, y + 0.99, 1.56],
    ];
    for (let i = 0; i < 4; i += 1) {
      const a = points[i]!;
      const b = points[(i + 1) % 4]!;
      const middle: V = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 1.47];
      const peak: V = [x + 0.5, y + 0.5, height];
      const shade = [0.85, 0.74, 1, 0.93][i]!;
      tri(a, middle, peak, roof, shade);
      tri(middle, b, peak, roof, shade);
      tri(a, [a[0], a[1], 1.45], middle, trim, shade);
      tri(middle, [b[0], b[1], 1.45], b, trim, shade);
    }
    box(x + 0.46, y + 0.46, height - 0.02, 0.08, 0.08, 0.11, trim);
    // Hanging lanterns leave the center of the walkable tile clear.
    box(x + 0.14, y + 0.14, 1.3, 0.1, 0.1, 0.16, '#ffe2a0');
    box(x + 0.76, y + 0.76, 1.3, 0.1, 0.1, 0.16, '#ffe2a0');
  }
  // Distinct roof silhouettes keep navigation cues readable even in winter.
  pavilion(20, 12, season === 'winter' ? '#dce8ec' : '#7682a3', '#595d78', '#b8b4d2', 1.9);
  pavilion(13, 8, season === 'winter' ? '#e1e9e8' : '#bc8b53', '#9d6742', '#c8b39b', 2.45);
  // A tall forest canopy, away from the center where the companion stands.
  box(4.08, 13.08, 0, 0.16, 0.16, 1.35, '#815c41');
  const foliage = season === 'winter' ? '#c4dcd6' : season === 'autumn' ? '#c18d50' : '#689a62';
  for (let i = 0; i < 9; i += 1) {
    const angle = (i / 9) * Math.PI * 2;
    const next = ((i + 1) / 9) * Math.PI * 2;
    const left: V = [4.3 + Math.cos(angle) * 0.48, 13.3 + Math.sin(angle) * 0.48, 1.65];
    const right: V = [4.3 + Math.cos(next) * 0.48, 13.3 + Math.sin(next) * 0.48, 1.65];
    tri(left, right, [4.28, 13.28, 2.34], foliage, 0.85 + (i % 3) * 0.07);
    tri(right, left, [4.2, 13.2, 1.22], foliage, 0.7);
  }
  return combineMeshes(Float32Array.from(out), meshBlocks(blocks));
}

export function combineMeshes(...meshes: Mesh[]): Mesh {
  const result = new Float32Array(meshes.reduce((n, mesh) => n + mesh.length, 0));
  let offset = 0;
  for (const mesh of meshes) {
    result.set(mesh, offset);
    offset += mesh.length;
  }
  return result;
}
