import type { Season } from './world-life.ts';
import type { Mesh } from './world-mesh.ts';
import { natureChunkMesh } from './world-nature.ts';
import { WORLD_HEIGHT, WORLD_WIDTH } from './world.ts';

export interface NatureRange {
  x: number;
  y: number;
  width: number;
  height: number;
  top: number;
  nearStart: number;
  nearCount: number;
  farStart: number;
  farCount: number;
}
export interface NatureLod {
  mesh: Mesh;
  fullCount: number;
  ranges: NatureRange[];
}

/** Both LODs are immutable, uploaded once. The complete near prefix remains available
 * to the cached sunlight pass, independent of the camera's current view. */
export function natureLod(season: Season): NatureLod {
  const near: Mesh[] = [];
  const far: Mesh[] = [];
  const ranges: NatureRange[] = [];
  let fullCount = 0;
  let farCount = 0;
  const size = 8;
  for (let y = 0; y < WORLD_HEIGHT; y += size) {
    for (let x = 0; x < WORLD_WIDTH; x += size) {
      const width = Math.min(size, WORLD_WIDTH - x);
      const height = Math.min(size, WORLD_HEIGHT - y);
      const bounds = { x, y, width, height };
      const a = natureChunkMesh(season, bounds);
      const b = natureChunkMesh(season, bounds, true);
      let top = 3;
      for (const mesh of [a, b]) {
        for (let i = 2; i < mesh.length; i += 6) top = Math.max(top, mesh[i]!);
      }
      ranges.push({
        ...bounds,
        top,
        nearStart: fullCount,
        nearCount: a.length / 6,
        farStart: farCount,
        farCount: b.length / 6,
      });
      near.push(a);
      far.push(b);
      fullCount += a.length / 6;
      farCount += b.length / 6;
    }
  }
  const mesh = new Float32Array((fullCount + farCount) * 6);
  let at = 0;
  for (const part of [...near, ...far]) {
    mesh.set(part, at);
    at += part.length;
  }
  for (const range of ranges) range.farStart += fullCount;
  return { mesh, fullCount, ranges };
}

/** Nearest distance to an expanded chunk volume, not the chunk center.
 * Expansion includes crown extent and wind. Hysteresis prevents repeated switches. */
export function nearNature(
  range: NatureRange,
  eye: readonly [number, number, number],
  quality: number,
  wasNear: boolean,
): boolean {
  const limit = quality > 1.5 ? 24 : quality > 0.5 ? 18 : 12;
  const threshold = limit + (wasNear ? 2 : -2);
  const dx = Math.max(0, range.x - 1 - eye[0], eye[0] - range.x - range.width - 1);
  const dy = Math.max(0, range.y - 1 - eye[1], eye[1] - range.y - range.height - 1);
  const dz = Math.max(0, -eye[2], eye[2] - range.top);
  return dx * dx + dy * dy + dz * dz <= threshold * threshold;
}

/** A conservative expanded box/frustum test. Keep intersecting chunks, including near plane.
 * The same coordinate convention and field of view as the WebGL vertex shader. */
export function visibleNature(
  range: NatureRange,
  eye: readonly [number, number, number],
  yaw: number,
  pitch: number,
  aspect: number,
): boolean {
  if (![...eye, yaw, pitch, aspect].every(Number.isFinite) || aspect <= 0) return true;
  const dx = range.x + range.width / 2 - eye[0];
  const dy = range.y + range.height / 2 - eye[1];
  const dz = range.top / 2 - eye[2];
  const hx = range.width / 2 + 1;
  const hy = range.height / 2 + 1;
  const hz = range.top / 2 + 0.2;
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const sp = Math.sin(pitch);
  const cp = Math.cos(pitch);
  const ax = -sy * cp;
  const ay = -cy * cp;
  const az = -sp;
  const depth = dx * ax + dy * ay + dz * az;
  const side = dx * cy - dy * sy;
  const ux = -sy * sp;
  const uy = -cy * sp;
  const up = dx * ux + dy * uy + dz * cp;
  // Projection of the expanded box onto each frustum plane normal.
  const support = (x: number, y: number, z: number) =>
    Math.abs(x) * hx + Math.abs(y) * hy + Math.abs(z) * hz;
  const radius = support(ax, ay, az);
  if (depth + radius < 0.1 || depth - radius > 150) return false;
  const horizontal = aspect / 1.8;
  const vertical = 1 / 1.8;
  for (const sign of [-1, 1]) {
    if (
      sign * side - horizontal * depth >
      support(sign * cy - horizontal * ax, -sign * sy - horizontal * ay, -horizontal * az)
    )
      return false;
    if (
      sign * up - vertical * depth >
      support(sign * ux - vertical * ax, sign * uy - vertical * ay, sign * cp - vertical * az)
    )
      return false;
  }
  return true;
}

/** Coalesce only consecutive visible ranges in their existing draw order.
 * Never bridge a culled chunk or reorder near/far vertices. */
export function submitNatureRanges(
  ranges: readonly NatureRange[],
  nearChunks: boolean[],
  eye: readonly [number, number, number],
  yaw: number,
  pitch: number,
  aspect: number,
  quality: number,
  draw: (first: number, count: number) => void,
) {
  let first = 0;
  let count = 0;
  let vertices = 0;
  let calls = 0;
  function flush() {
    if (!count) return;
    draw(first, count);
    calls += 1;
    count = 0;
  }
  for (const [i, range] of ranges.entries()) {
    if (!visibleNature(range, eye, yaw, pitch, aspect)) continue;
    const near = nearNature(range, eye, quality, nearChunks[i] ?? true);
    nearChunks[i] = near;
    const start = near ? range.nearStart : range.farStart;
    const size = near ? range.nearCount : range.farCount;
    if (!size) continue;
    if (count && first + count !== start) flush();
    if (!count) first = start;
    count += size;
    vertices += size;
  }
  flush();
  return { vertices, calls };
}
