import type { Direction, Point } from './world.ts';

const DELTA: Record<Direction, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/** Same azimuth as the WebGL and Canvas projections. */
export function cameraAngle(yaw: number): number {
  return ((yaw % 4) * Math.PI) / 2 + Math.PI / 4;
}

/** Inverse horizontal projection: screen right = (cos,-sin), down = (sin,cos). */
export function screenVector(directions: readonly Direction[], angle = 0): Point {
  if (!Number.isFinite(angle)) return { x: 0, y: 0 };
  let x = 0;
  let y = 0;
  for (const direction of new Set(directions)) {
    x += DELTA[direction].x;
    y += DELTA[direction].y;
  }
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return { x: x * c + y * s, y: -x * s + y * c };
}

/** Grid walking/gliding: closest of eight directions, with safe corner checks.
 * If the diagonal is obstructed, slide along a positively aligned open axis.
 */
export function relativeTileStep(
  point: Point,
  direction: Direction,
  angle: number,
  allowed: (point: Point) => boolean,
): Point {
  return relativeHeldStep(point, [direction], angle, allowed);
}

export function relativeHeldStep(
  point: Point,
  directions: readonly Direction[],
  angle: number,
  allowed: (point: Point) => boolean,
): Point {
  const v = screenVector(directions, angle);
  if (Math.hypot(v.x, v.y) < 0.000001) return point;
  const octant = Math.round(Math.atan2(v.y, v.x) / (Math.PI / 4));
  const dx = Math.round(Math.cos((octant * Math.PI) / 4));
  const dy = Math.round(Math.sin((octant * Math.PI) / 4));
  const next = { x: point.x + dx, y: point.y + dy };
  const horizontal = { x: point.x + dx, y: point.y };
  const vertical = { x: point.x, y: point.y + dy };
  if (allowed(next) && (!dx || !dy || (allowed(horizontal) && allowed(vertical)))) {
    return next;
  }
  if (dx && dy) {
    const candidates =
      Math.abs(v.x) + 1e-9 >= Math.abs(v.y) ? [horizontal, vertical] : [vertical, horizontal];
    return candidates.find(allowed) ?? point;
  }
  return point;
}

/** Deliberate repeat independent of OS keyboard delay and browser key repeat. */
export const WALK_REPEAT_MS = 380;
