import { WORLD_MAP, walkable, type Point } from './world.ts';
import type { Camera3D } from './world-webgl.ts';

/** Invert the same perspective basis and 1.8 focal scale as world-webgl. */
export function groundAtScreen(
  camera: Camera3D,
  u: number,
  v: number,
  aspect: number,
): Point | null {
  const values = [camera.x, camera.y, camera.z, camera.yaw, camera.pitch, camera.distance];
  if (!values.every(Number.isFinite) || ![u, v, aspect].every(Number.isFinite)) return null;
  if (aspect <= 0 || u < 0 || u > 1 || v < 0 || v > 1) return null;
  const cy = Math.cos(camera.yaw);
  const sy = Math.sin(camera.yaw);
  const cp = Math.cos(camera.pitch);
  const sp = Math.sin(camera.pitch);
  const right = ((2 * u - 1) * aspect) / 1.8;
  const up = (1 - 2 * v) / 1.8;
  const ex = camera.x + camera.distance * sy * cp;
  const ey = camera.y + camera.distance * cy * cp;
  const ez = camera.z + camera.distance * sp;
  const dx = right * cy - up * sy * sp - sy * cp;
  const dy = -right * sy - up * cy * sp - cy * cp;
  const dz = up * cp - sp;
  if (dz >= -0.000001) return null;
  // Bridge deck is above land. Select it only when the ray meets that tile.
  for (const height of [0.16, 0]) {
    const depth = (height - ez) / dz;
    if (depth < 0.1 || depth > 150) continue;
    const point = { x: Math.floor(ex + depth * dx), y: Math.floor(ey + depth * dy) };
    if (height > 0 && WORLD_MAP[point.y]?.[point.x] !== '+') continue;
    return walkable(point) ? point : null;
  }
  return null;
}

export function pinchZoom(initialZoom: number, initialSpan: number, span: number) {
  if (![initialZoom, initialSpan, span].every(Number.isFinite) || initialSpan <= 0 || span <= 0)
    return initialZoom;
  return Math.max(1.05, Math.min(3.2, initialZoom * (span / initialSpan)));
}

/** Keep the original default and portrait framing, with continuous pinch distance. */
export function touchCameraDistance(zoom: number, normal: number) {
  if (zoom <= 1.5) return normal * (1.5 / Math.max(1.05, zoom));
  if (zoom <= 2.5) return normal + (3.3 - normal) * (zoom - 1.5);
  return 3.3 * (2.5 / zoom);
}
