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
