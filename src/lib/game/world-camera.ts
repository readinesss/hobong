import { matureTree } from '../../world/core/landing-sites.ts';
import { WORLD_MAP } from './world.ts';
import type { Camera3D } from './world-webgl.ts';

interface Obstacle {
  min: [number, number, number];
  max: [number, number, number];
}

/** Camera ray against expanded conservative scenery bounds. Never change player collision. */
export function rayEntry(origin: readonly number[], direction: readonly number[], box: Obstacle) {
  let near = 0;
  let far = Infinity;
  for (let i = 0; i < 3; i += 1) {
    const p = origin[i]!;
    const d = direction[i]!;
    const min = box.min[i]!;
    const max = box.max[i]!;
    if (Math.abs(d) < 1e-8) {
      if (p < min || p > max) return Infinity;
      continue;
    }
    const a = (min - p) / d;
    const b = (max - p) / d;
    near = Math.max(near, Math.min(a, b));
    far = Math.min(far, Math.max(a, b));
    if (near > far) return Infinity;
  }
  return near;
}

const obstacles: Obstacle[] = [];
for (let y = 0; y < WORLD_MAP.length; y += 1) {
  for (let x = 0; x < WORLD_MAP[y]!.length; x += 1) {
    if (WORLD_MAP[y]![x] !== '#' || (y === 0 && (x === 1 || x === 2))) continue;
    obstacles.push({
      min: [x + 0.02, y + 0.02, -0.1],
      max: [x + 0.98, y + 0.98, matureTree(x, y) ? 6.0 : 2.15],
    });
  }
}
obstacles.push({ min: [0.86, -0.12, -0.1], max: [2.79, 1.11, 1.74] });

/** Match the perspective shader camera axis; pull in immediately, restore smoothly. */
export function safeCameraDistance(camera: Camera3D): number {
  const origin = [camera.x, camera.y, camera.z];
  const direction = [
    Math.sin(camera.yaw) * Math.cos(camera.pitch),
    Math.cos(camera.yaw) * Math.cos(camera.pitch),
    Math.sin(camera.pitch),
  ];
  let distance = camera.distance;
  for (const box of obstacles) {
    const hit = rayEntry(origin, direction, box);
    // A focus inside an expanded bound (e.g. canopy overflight) is not a camera blocker.
    if (hit > 0.35 && hit < distance) distance = Math.max(0.85, hit - 0.16);
  }
  return distance;
}
