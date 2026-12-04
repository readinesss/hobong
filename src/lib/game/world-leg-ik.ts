/** Analytic two-link IK, independent of the renderer. All distances are in world units. */
export type Vec = [number, number, number];
export const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const plus = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const scale = (a: Vec, s: number): Vec => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
export function unit(a: Vec, fallback: Vec = [0, 0, -1]): Vec {
  const length = Math.hypot(...a);
  return length > 1e-8 ? scale(a, 1 / length) : fallback;
}
export function solveLeg(hip: Vec, target: Vec, upper: number, lower: number, pole: Vec) {
  const delta = minus(target, hip);
  const direction = unit(delta);
  const distance = Math.max(
    Math.abs(upper - lower) + 0.00001,
    Math.min(upper + lower - 0.00001, Math.hypot(...delta)),
  );
  const along = (upper * upper - lower * lower + distance * distance) / (2 * distance);
  const bend = Math.sqrt(Math.max(0, upper * upper - along * along));
  const perpendicular = minus(pole, scale(direction, dot(pole, direction)));
  const fallback = unit(cross(direction, Math.abs(direction[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0]));
  return {
    knee: plus(hip, plus(scale(direction, along), scale(unit(perpendicular, fallback), bend))),
    foot: plus(hip, scale(direction, distance)),
  };
}

export interface FootPlant {
  anchor: Vec;
  swingFrom: Vec | null;
  swingTo: Vec | null;
  progress: number;
}
export function newPlant(at: Vec): FootPlant {
  return { anchor: at, swingFrom: null, swingTo: null, progress: 0 };
}
/** Stance anchors remain in world space. Only a swing changes the anchor. */
export function stepPlant(
  plant: FootPlant,
  desired: Vec,
  dt: number,
  lift: number,
  mayStep: boolean,
): Vec {
  if (!plant.swingTo && mayStep && Math.hypot(...minus(desired, plant.anchor)) > 0.085) {
    plant.swingFrom = plant.anchor;
    plant.swingTo = desired;
    plant.progress = 0;
  }
  if (!plant.swingFrom || !plant.swingTo) return plant.anchor;
  plant.progress = Math.min(1, plant.progress + Math.max(0, Math.min(0.08, dt)) / 0.12);
  const t = plant.progress;
  const s = t * t * (3 - 2 * t);
  const pos = plus(plant.swingFrom, scale(minus(plant.swingTo, plant.swingFrom), s));
  pos[2] += Math.sin(t * Math.PI) * lift;
  if (t === 1) {
    plant.anchor = plant.swingTo;
    plant.swingFrom = null;
    plant.swingTo = null;
  }
  return pos;
}
