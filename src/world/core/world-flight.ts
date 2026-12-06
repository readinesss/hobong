import {
  WORLD_MAP,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  walkable,
  type Point,
  type Direction,
} from './world.ts';

import { rotateStick, stickVector } from './world-analog.ts';
import { screenVector } from './world-controls.ts';

export type AirState = Point & { altitude: number; lastLand: Point; vx?: number; vy?: number };
export const AIR_SPEED = 3.6;
export const MAX_ALTITUDE = 40;
export const MIN_ALTITUDE = 1.2;
const CLIMB_SPEED = 6;

function nextAltitude(state: AirState, rise: number, seconds: number): number {
  const vertical = Number.isFinite(rise) ? Math.max(-5, Math.min(5, rise)) : 0;
  const altitude = Number.isFinite(state.altitude) ? state.altitude : 1.7;
  return Math.max(
    MIN_ALTITUDE,
    Math.min(MAX_ALTITUDE, altitude + vertical * seconds * CLIMB_SPEED),
  );
}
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
  angle = 0,
): AirState {
  const seconds = Number.isFinite(dt) ? Math.max(0, Math.min(0.05, dt)) : 0;
  const { x: dx, y: dy } = screenVector(directions, angle);
  const length = Math.hypot(dx, dy) || 1;
  const scale = (seconds * AIR_SPEED) / length;
  const tileBefore = airTile(state);
  const requested = nextAltitude(state, rise, seconds);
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
    // An immediate altitude-only action must not cancel the existing cruise velocity.
    ...(directions.length === 0 && (state.vx !== undefined || state.vy !== undefined)
      ? { vx: state.vx, vy: state.vy }
      : {}),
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
  angle = 0,
): AirState {
  const v = screenVector(directions, angle);
  const length = Math.hypot(v.x, v.y) || 1;
  return airCruiseVector(state, { x: v.x / length, y: v.y / length }, dt, rise);
}

export function airStick(state: AirState, input: Point, dt: number, rise: number, angle: number) {
  return airCruiseVector(state, rotateStick(stickVector(input.x, input.y), angle), dt, rise);
}

function airCruiseVector(state: AirState, input: Point, dt: number, rise: number): AirState {
  const seconds = Number.isFinite(dt) ? Math.max(0, Math.min(0.05, dt)) : 0;
  const { x: dx, y: dy } = input;
  const ease = 1 - Math.exp(-seconds * (dx || dy ? 12 : 19));
  let vx = (state.vx ?? 0) + (dx * AIR_SPEED - (state.vx ?? 0)) * ease;
  let vy = (state.vy ?? 0) + (dy * AIR_SPEED - (state.vy ?? 0)) * ease;
  if (Math.abs(vx) < 0.035) vx = 0;
  if (Math.abs(vy) < 0.035) vy = 0;
  const requestedAltitude = nextAltitude(state, rise, seconds);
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
