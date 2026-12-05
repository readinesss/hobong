import type { Season } from './world-life.ts';
import { colorOf, type Mesh } from './world-mesh.ts';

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

export function combineMeshes(...meshes: Mesh[]): Mesh {
  const result = new Float32Array(meshes.reduce((n, mesh) => n + mesh.length, 0));
  let offset = 0;
  for (const mesh of meshes) {
    result.set(mesh, offset);
    offset += mesh.length;
  }
  return result;
}
