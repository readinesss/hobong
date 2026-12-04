import {
  WORLD_MAP,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  walkable,
  type Point,
  type Direction,
} from './world.ts';

export type AirState = Point & { altitude: number; lastLand: Point; vx?: number; vy?: number };
export const AIR_SPEED = 3.6;
const VECTORS: Record<Direction, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};
export function airStart(point: Point): AirState {
  return { ...point, altitude: 1.7, lastLand: point };
}
export function airTile(point: Point): Point {
  return { x: Math.round(point.x), y: Math.round(point.y) };
}
/** Fixed-step integration, axis sliding, bounded dt; never skip a cell even after a stalled tab. */
export function airAdvance(
  state: AirState,
  directions: readonly Direction[],
  dt: number,
  rise = 0,
): AirState {
  const seconds = Number.isFinite(dt) ? Math.max(0, Math.min(0.05, dt)) : 0;
  let dx = 0;
  let dy = 0;
  for (const direction of new Set(directions)) {
    dx += VECTORS[direction].x;
    dy += VECTORS[direction].y;
  }
  const length = Math.hypot(dx, dy) || 1;
  const scale = (seconds * AIR_SPEED) / length;
  const tileBefore = airTile(state);
  const requested = Math.max(1.2, Math.min(5, state.altitude + rise * seconds * 2));
  const altitude =
    WORLD_MAP[tileBefore.y]?.[tileBefore.x] === '#'
      ? Math.max(CANOPY_CLEARANCE, requested)
      : requested;
  let x = state.x;
  let y = state.y;
  if (airPassable({ x: x + dx * scale, y }, altitude)) x += dx * scale;
  if (airPassable({ x, y: y + dy * scale }, altitude)) y += dy * scale;
  const tile = airTile({ x, y });
  return {
    x,
    y,
    altitude,
    lastLand: walkable(tile) ? tile : state.lastLand,
  };
}
export const CANOPY_CLEARANCE = 2.8;
export function airPassable(point: Point, altitude: number): boolean {
  const { x, y } = airTile(point);
  if (x <= 0 || y <= 0 || x >= WORLD_WIDTH - 1 || y >= WORLD_HEIGHT - 1) return false;
  const cell = WORLD_MAP[y]?.[x];
  return cell !== undefined && (cell !== '#' || altitude >= CANOPY_CLEARANCE);
}
export function airLand(state: AirState): Point {
  const tile = airTile(state);
  return walkable(tile) ? tile : state.lastLand;
}

/** Responsive acceleration and braking with the same conservative collision/landing rules. */
export function airCruise(
  state: AirState,
  directions: readonly Direction[],
  dt: number,
  rise = 0,
): AirState {
  const seconds = Number.isFinite(dt) ? Math.max(0, Math.min(0.05, dt)) : 0;
  let dx = 0;
  let dy = 0;
  for (const direction of new Set(directions)) {
    dx += VECTORS[direction].x;
    dy += VECTORS[direction].y;
  }
  const length = Math.hypot(dx, dy) || 1;
  const ease = 1 - Math.exp(-seconds * (dx || dy ? 12 : 19));
  let vx = (state.vx ?? 0) + ((dx / length) * AIR_SPEED - (state.vx ?? 0)) * ease;
  let vy = (state.vy ?? 0) + ((dy / length) * AIR_SPEED - (state.vy ?? 0)) * ease;
  if (Math.abs(vx) < 0.035) vx = 0;
  if (Math.abs(vy) < 0.035) vy = 0;
  const requestedAltitude = Math.max(1.2, Math.min(5, state.altitude + rise * seconds * 2));
  const current = airTile(state);
  const altitude =
    WORLD_MAP[current.y]?.[current.x] === '#'
      ? Math.max(CANOPY_CLEARANCE, requestedAltitude)
      : requestedAltitude;
  let x = state.x;
  let y = state.y;
  if (airPassable({ x: x + vx * seconds, y }, altitude)) x += vx * seconds;
  else vx = 0;
  if (airPassable({ x, y: y + vy * seconds }, altitude)) y += vy * seconds;
  else vy = 0;
  const tile = airTile({ x, y });
  return {
    x,
    y,
    vx,
    vy,
    altitude,
    lastLand: walkable(tile) ? tile : state.lastLand,
  };
}
