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
  return { distance: 8.8 - 1.2 * t, pitch: 0.64 + 0.72 * t };
}

/** The vertical half-FOV is atan(1/1.8). Below the lowest cloud, a fully
 * downward-facing frustum cannot intersect the cloud batch at all. */
export function maySeeClouds(cameraZ: number, pitch: number): boolean {
  return !Number.isFinite(cameraZ) || !Number.isFinite(pitch) || cameraZ >= 7.5 || pitch < 0.51;
}

/** Original low-poly cumulus shapes in three world-space layers, no textures or network. */
export function cloudMesh(): Mesh {
  return cloudGeometry(false);
}

/** Position, encoded normal, center and radii of each analytic cloud puff. */
export function cloudVolumeMesh(): Mesh {
  return cloudGeometry(true);
}

export interface CloudLayerRange {
  first: number;
  count: number;
  minZ: number;
  maxZ: number;
}

/** Keep the existing immutable proxy vertices, indexed by their actual height bounds. */
export function cloudVolumeLayers(): { mesh: Mesh; layers: CloudLayerRange[] } {
  const layers: CloudLayerRange[] = [];
  return { mesh: cloudGeometry(true, layers), layers };
}

/** For a steep view, every ray is on one side of the horizontal plane through the eye.
 * Keep intersecting layers and a small precision margin. The surviving interval is
 * contiguous, so even when all layers are visible the renderer submits just one draw. */
export function visibleCloudRange(
  layers: readonly CloudLayerRange[],
  cameraZ: number,
  pitch: number,
): { first: number; count: number } {
  let first = 0;
  let end = 0;
  const valid =
    Number.isFinite(cameraZ) && Number.isFinite(pitch) && Math.abs(pitch) <= Math.PI / 2;
  for (const layer of layers) {
    if (valid && pitch >= 0.51 && layer.minZ > cameraZ + 0.02) continue;
    if (valid && pitch <= -0.51 && layer.maxZ < cameraZ - 0.02) continue;
    if (end === 0) first = layer.first;
    end = layer.first + layer.count;
  }
  return { first, count: end - first };
}

function cloudGeometry(volume: boolean, layers?: CloudLayerRange[]): Mesh {
  const out: number[] = [];
  type V = [number, number, number];
  function puff(cx: number, cy: number, z: number, rx: number, ry: number, rz: number) {
    const rings = 6;
    const slices = 10;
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
        // This cloud-only batch stores encoded ellipsoid surface normals in RGB.
        // The shader interpolates them to soften the silhouette independently of tessellation.
        const nx = (p[0] - cx) / (rx * rx);
        const ny = (p[1] - cy) / (ry * ry);
        const nz = (p[2] - z) / (rz * rz);
        const length = Math.hypot(nx, ny, nz) || 1;
        out.push(
          ...p,
          0.5 + (0.5 * nx) / length,
          0.5 + (0.5 * ny) / length,
          0.5 + (0.5 * nz) / length,
        );
        if (volume) out.push(cx, cy, z, rx, ry, rz);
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
  const stride = volume ? 12 : 6;
  for (const [layer, height] of CLOUD_LEVELS.entries()) {
    const first = out.length / stride;
    for (let i = 0; i < 7; i += 1) {
      const x = -5 + ((i * 17 + layer * 11) % 49);
      const y = -4 + ((i * 11 + layer * 7) % 31);
      const size = 1.75 + ((i + layer * 2) % 5) * 0.32;
      puff(x, y, height, size * 1.55, size * 0.9, size * 0.58);
      puff(x - size * 0.95, y + 0.2, height - 0.22, size, size * 0.78, size * 0.4);
      puff(x + size * 0.85, y - 0.35, height + 0.4, size * 1.05, size * 0.82, size * 0.68);
    }
    if (layers) {
      let minZ = Infinity;
      let maxZ = -Infinity;
      for (let i = first * stride + 2; i < out.length; i += stride) {
        minZ = Math.min(minZ, out[i]!);
        maxZ = Math.max(maxZ, out[i]!);
      }
      layers.push({ first, count: out.length / stride - first, minZ, maxZ });
    }
  }
  return Float32Array.from(out);
}

/** CPU reference for the optical path inside a puff, clipped at the camera. */
export function cloudChord(
  point: readonly [number, number, number],
  direction: readonly [number, number, number],
  radii: readonly [number, number, number],
  eyeDistance: number,
): number {
  if (radii.some((r) => !Number.isFinite(r) || r <= 0) || !Number.isFinite(eyeDistance)) return 0;
  const p = point.map((v, i) => v / radii[i]!);
  const d = direction.map((v, i) => v / radii[i]!);
  const aa = d.reduce((sum, v) => sum + v * v, 0);
  if (!Number.isFinite(aa) || aa < 1e-8) return 0;
  const bb = p.reduce((sum, v, i) => sum + v * d[i]!, 0);
  const cc = p.reduce((sum, v) => sum + v * v, -1);
  const discriminant = bb * bb - aa * cc;
  if (!Number.isFinite(discriminant) || discriminant <= 0) return 0;
  const root = Math.sqrt(discriminant);
  const near = Math.max(-Math.max(0, eyeDistance), (-bb - root) / aa);
  return Math.max(0, (-bb + root) / aa - near);
}
