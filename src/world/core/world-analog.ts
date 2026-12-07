import { walkable, type Point } from './world.ts';

export function stickVector(x: number, y: number): Point {
  const length = Math.hypot(x, y);
  if (!Number.isFinite(length) || length <= 0.12) return { x: 0, y: 0 };
  const magnitude = (Math.min(length, 1) - 0.12) / 0.88;
  return { x: (x / length) * magnitude, y: (y / length) * magnitude };
}

export function rotateStick(v: Point, angle: number): Point {
  if (!Number.isFinite(angle)) return { x: 0, y: 0 };
  return {
    x: v.x * Math.cos(angle) + v.y * Math.sin(angle),
    y: -v.x * Math.sin(angle) + v.y * Math.cos(angle),
  };
}

export function groundTile(p: Point): Point {
  return { x: Math.round(p.x), y: Math.round(p.y) };
}

/** A small circular footprint conservatively checked against the collision grid. */
export function groundClear(p: Point): boolean {
  return [-0.16, 0, 0.16].every((x) =>
    [-0.16, 0, 0.16].every((y) => walkable(groundTile({ x: p.x + x, y: p.y + y }))),
  );
}

export function walkAnalog(p: Point, input: Point, angle: number, dt: number): Point {
  const v = rotateStick(stickVector(input.x, input.y), angle);
  const distance = Math.max(0, Math.min(0.05, Number.isFinite(dt) ? dt : 0)) * 3.1;
  const x = p.x + v.x * distance;
  const y = p.y + v.y * distance;
  if (groundClear({ x, y })) return { x, y };
  if (groundClear({ x, y: p.y })) return { x, y: p.y };
  if (groundClear({ x: p.x, y })) return { x: p.x, y };
  return p;
}

/** A direct, bounded walking step; the collision footprint remains identical to joystick walking. */
export function groundToward(p: Point, target: Point, dt: number): Point {
  const distance = Math.hypot(target.x - p.x, target.y - p.y);
  if (!Number.isFinite(distance) || distance < 0.000001) return p;
  const step = Math.min(distance, Math.max(0, Math.min(0.05, Number.isFinite(dt) ? dt : 0)) * 3.1);
  const next = {
    x: p.x + ((target.x - p.x) * step) / distance,
    y: p.y + ((target.y - p.y) * step) / distance,
  };
  return groundClear(next) ? next : p;
}

/** Test the swept footprint, not only the destination tile. */
export function groundLineClear(p: Point, target: Point): boolean {
  const distance = Math.hypot(target.x - p.x, target.y - p.y);
  if (!Number.isFinite(distance) || distance > 150) return false;
  const steps = Math.max(1, Math.ceil(distance / 0.12));
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    if (!groundClear({ x: p.x + (target.x - p.x) * t, y: p.y + (target.y - p.y) * t }))
      return false;
  }
  return true;
}
