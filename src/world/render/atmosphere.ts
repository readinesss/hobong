import type { Mesh } from '../../lib/game/world-mesh.ts';

export const CLOUD_LEVELS = [10, 20, 30] as const;

export function skyBand(altitude: number): string {
  if (altitude < 8) return '저고도';
  if (altitude < 33) return '구름층';
  return '구름 위';
}

/** Keep the actor framed at high altitude; camera remains close enough to see its expression. */
export function flightView(altitude: number) {
  const t = Math.max(0, Math.min(1, ((Number.isFinite(altitude) ? altitude : 0) - 5) / 35));
  return { distance: 8.8 + 3 * t, pitch: 0.64 + 0.26 * t };
}

/** Original low-poly cumulus shapes in three world-space layers, no textures or network. */
export function cloudMesh(): Mesh {
  const out: number[] = [];
  type V = [number, number, number];
  function puff(cx: number, cy: number, z: number, rx: number, ry: number, rz: number) {
    const rings = 5;
    const slices = 8;
    function at(row: number, col: number): V {
      const lat = (row / rings - 0.5) * Math.PI;
      const a = (col / slices) * Math.PI * 2;
      return [
        cx + rx * Math.cos(lat) * Math.cos(a),
        cy + ry * Math.cos(lat) * Math.sin(a),
        z + rz * Math.sin(lat),
      ];
    }
    function triangle(a: V, b: V, c: V) {
      for (const p of [a, b, c]) {
        const nx = (p[0] - cx) / rx;
        const ny = (p[1] - cy) / ry;
        const nz = (p[2] - z) / rz;
        const sun = Math.max(0, -nx * 0.4 + ny * 0.3 + nz * 0.8);
        const light = 0.68 + 0.13 * (nz * 0.5 + 0.5) + 0.19 * sun;
        out.push(...p, light * 0.95, light * 0.98, light);
      }
    }
    for (let row = 0; row < rings; row += 1) {
      for (let col = 0; col < slices; col += 1) {
        const a = at(row, col);
        const b = at(row, col + 1);
        const c = at(row + 1, col);
        const d = at(row + 1, col + 1);
        if (row > 0) triangle(a, b, c);
        if (row < rings - 1) triangle(b, d, c);
      }
    }
  }
  for (const [layer, height] of CLOUD_LEVELS.entries()) {
    for (let i = 0; i < 7; i += 1) {
      const x = -5 + ((i * 17 + layer * 11) % 49);
      const y = -4 + ((i * 11 + layer * 7) % 31);
      const size = 1.75 + ((i + layer * 2) % 5) * 0.32;
      puff(x, y, height, size * 1.4, size * 0.85, size * 0.52);
      puff(x - size * 0.9, y + 0.2, height - 0.28, size * 0.9, size * 0.7, size * 0.37);
      puff(x + size * 0.9, y - 0.3, height + 0.25, size, size * 0.78, size * 0.62);
    }
  }
  return Float32Array.from(out);
}
