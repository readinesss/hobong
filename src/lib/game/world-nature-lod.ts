import type { Season } from './world-life.ts';
import type { Mesh } from './world-mesh.ts';
import { natureChunkMesh } from './world-nature.ts';
import { WORLD_HEIGHT, WORLD_WIDTH } from './world.ts';

export interface NatureRange {
  x: number;
  y: number;
  width: number;
  height: number;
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
      ranges.push({
        ...bounds,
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
  const dz = Math.max(0, -eye[2], eye[2] - 3);
  return dx * dx + dy * dy + dz * dz <= threshold * threshold;
}

/** A conservative sphere/frustum test. Keep intersecting chunks, including near plane.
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
  const dz = 1.5 - eye[2];
  const radius = Math.hypot(range.width / 2 + 1, range.height / 2 + 1, 1.7);
  const forward = dx * Math.sin(yaw) + dy * Math.cos(yaw);
  const depth = -forward * Math.cos(pitch) - dz * Math.sin(pitch);
  const side = dx * Math.cos(yaw) - dy * Math.sin(yaw);
  const up = dz * Math.cos(pitch) - forward * Math.sin(pitch);
  const horizontal = aspect / 1.8;
  const vertical = 1 / 1.8;
  return (
    depth + radius >= 0.1 &&
    depth - radius <= 150 &&
    Math.abs(side) <= depth * horizontal + radius * Math.hypot(1, horizontal) &&
    Math.abs(up) <= depth * vertical + radius * Math.hypot(1, vertical)
  );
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
