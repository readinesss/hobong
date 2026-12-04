import { WORLD_MAP, walkable, type Point, type Direction } from './world.ts';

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
function passable(point: Point): boolean {
  const tile = airTile(point);
  const cell = WORLD_MAP[tile.y]?.[tile.x];
  return cell !== undefined && cell !== '#';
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
  let x = state.x;
  let y = state.y;
  if (passable({ x: x + dx * scale, y })) x += dx * scale;
  if (passable({ x, y: y + dy * scale })) y += dy * scale;
  const tile = airTile({ x, y });
  return {
    x,
    y,
    altitude: Math.max(1.2, Math.min(5, state.altitude + rise * seconds * 2)),
    lastLand: walkable(tile) ? tile : state.lastLand,
  };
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
  let x = state.x;
  let y = state.y;
  if (passable({ x: x + vx * seconds, y })) x += vx * seconds;
  else vx = 0;
  if (passable({ x, y: y + vy * seconds })) y += vy * seconds;
  else vy = 0;
  const tile = airTile({ x, y });
  return {
    x,
    y,
    vx,
    vy,
    altitude: Math.max(1.2, Math.min(5, state.altitude + rise * seconds * 2)),
    lastLand: walkable(tile) ? tile : state.lastLand,
  };
}
