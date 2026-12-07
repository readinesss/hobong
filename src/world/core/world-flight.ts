import {
  expeditionFloor,
  outsideVillage,
  siteNear,
  villageFlightFloor,
  type LandingSite,
} from './landing-sites.ts';
import {
  WORLD_MAP,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  walkable,
  type Point,
  type Direction,
} from './world.ts';

import { groundClear, rotateStick, stickVector } from './world-analog.ts';
import { screenVector } from './world-controls.ts';

export type AirState = Point & {
  altitude: number;
  lastLand: Point;
  vx?: number;
  vy?: number;
  expedition?: boolean;
};
export const AIR_SPEED = 3.6;
export const MAX_ALTITUDE = 80;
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
  return { ...point, altitude: 1.7, lastLand: airTile(point) };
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
  const requested = nextAltitude(state, rise, seconds);
  const altitude = Math.max(flightFloor(state, !!state.expedition), requested);
  let x = state.x;
  let y = state.y;
  if (airPassable({ x: x + dx * scale, y }, altitude, state.expedition)) x += dx * scale;
  if (airPassable({ x, y: y + dy * scale }, altitude, state.expedition)) y += dy * scale;
  const tile = airTile({ x, y });
  return {
    x,
    y,
    altitude,
    ...(state.expedition ? { expedition: true } : {}),
    // An immediate altitude-only action must not cancel the existing cruise velocity.
    ...(directions.length === 0 && (state.vx !== undefined || state.vy !== undefined)
      ? { vx: state.vx, vy: state.vy }
      : {}),
    lastLand: walkable(tile) ? tile : state.lastLand,
  };
}
export const CANOPY_CLEARANCE = 2.8;
export function flightFloor(point: Point, expedition = false) {
  return expedition && outsideVillage(point) ? expeditionFloor(point) : villageFlightFloor(point);
}
export function airPassable(point: Point, altitude: number, expedition = false): boolean {
  const { x, y } = airTile(point);
  if (![point.x, point.y, altitude].every(Number.isFinite)) return false;
  if (expedition && outsideVillage(point)) {
    return (
      point.x >= -42 &&
      point.y >= -42 &&
      point.x < WORLD_WIDTH + 42 &&
      point.y < WORLD_HEIGHT + 42 &&
      altitude >= expeditionFloor(point)
    );
  }
  if (x <= 0 || y <= 0 || x >= WORLD_WIDTH - 1 || y >= WORLD_HEIGHT - 1) return false;
  return WORLD_MAP[y]?.[x] !== undefined && altitude >= villageFlightFloor(point);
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
  const altitude = Math.max(flightFloor(state, !!state.expedition), requestedAltitude);
  let x = state.x;
  let y = state.y;
  if (airPassable({ x: x + vx * seconds, y }, altitude, state.expedition)) x += vx * seconds;
  else vx = 0;
  if (airPassable({ x, y: y + vy * seconds }, altitude, state.expedition)) y += vy * seconds;
  else vy = 0;
  const tile = airTile({ x, y });
  return {
    x,
    y,
    vx,
    vy,
    altitude,
    ...(state.expedition ? { expedition: true } : {}),
    lastLand: walkable(tile) ? tile : state.lastLand,
  };
}

export interface LandingPlan {
  start: AirState;
  target: Point;
  floor: number;
  seconds: number;
  site?: LandingSite;
}

function landingFloor(p: Point) {
  const tile = airTile(p);
  return (WORLD_MAP[tile.y]?.[tile.x] === '+' ? 0.16 : 0) + 0.02;
}

/** Select a reachable clear patch ahead. Do not teleport to lastLand. */
export function planLanding(air: AirState, direction: Point): LandingPlan | null {
  if (![air.x, air.y, air.altitude, direction.x, direction.y].every(Number.isFinite)) return null;
  const speed = Math.hypot(air.vx ?? 0, air.vy ?? 0);
  const course =
    speed > 0.2 ? Math.atan2(air.vy ?? 0, air.vx ?? 0) : Math.atan2(direction.y, direction.x);
  const reach = Math.min(13, Math.max(2, air.altitude * 0.35 + speed * 0.45));
  const candidates: Point[] = [];
  for (const turn of [0, 0.4, -0.4, 0.8, -0.8, 1.57, -1.57, Math.PI]) {
    for (const distance of [reach, reach * 0.65, reach * 0.35, 0.6]) {
      candidates.push({
        x: air.x + Math.cos(course + turn) * distance,
        y: air.y + Math.sin(course + turn) * distance,
      });
    }
  }
  candidates.push({ x: air.x, y: air.y }, airTile(air), air.lastLand);
  for (const target of candidates) {
    if (!groundClear(target)) continue;
    const floor = landingFloor(target);
    if (floor >= air.altitude) continue;
    const distance = Math.hypot(target.x - air.x, target.y - air.y);
    const steps = Math.max(1, Math.ceil(distance / 0.1));
    let clear = true;
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const p = { x: air.x + (target.x - air.x) * t, y: air.y + (target.y - air.y) * t };
      const z = air.altitude + (floor - air.altitude) * t;
      if (i < steps && z >= MIN_ALTITUDE && !airPassable(p, z, air.expedition)) {
        clear = false;
        break;
      }
      // The last part of the approach must stay above a walkable footprint.
      if (
        (z < 0.5 && !groundClear(p)) ||
        (villageFlightFloor(p) > MIN_ALTITUDE && z < villageFlightFloor(p))
      ) {
        clear = false;
        break;
      }
    }
    if (clear) {
      return {
        start: { ...air },
        target: { ...target },
        floor,
        seconds: Math.max(0.65, (2 * distance) / 4.8, (2 * (air.altitude - floor)) / 12),
      };
    }
  }
  return null;
}

/** A separate elevated support approach only when directly above a clear landing site. */
export function planElevatedLanding(air: AirState): LandingPlan | null {
  const site = siteNear(air, air.altitude, !!air.expedition);
  if (!site || air.altitude < flightFloor(air, !!air.expedition) - 0.001) return null;
  if (Math.hypot(air.vx ?? 0, air.vy ?? 0) > 1.2) return null;
  const target = { x: site.x, y: site.y };
  return {
    start: { ...air },
    target,
    floor: site.top + 0.02,
    seconds: Math.max(0.8, (air.altitude - site.top) * 0.4),
    site,
  };
}

/** Continuous descent and horizontal braking; zero velocity at touchdown. */
export function sampleLanding(plan: LandingPlan, elapsed: number) {
  const u = Math.max(0, Math.min(1, elapsed / plan.seconds));
  const t = u * (2 - u);
  const { start, target, floor } = plan;
  const state: AirState = {
    ...start,
    x: start.x + (target.x - start.x) * t,
    y: start.y + (target.y - start.y) * t,
    altitude: start.altitude + (floor - start.altitude) * t,
    vx: ((target.x - start.x) * 2 * (1 - u)) / plan.seconds,
    vy: ((target.y - start.y) * 2 * (1 - u)) / plan.seconds,
  };
  return { state, done: u === 1 };
}

/** Camera pitch is a climb command only while steering through the air. */
export function flightPitchRate(offset: number, moving: boolean) {
  if (!moving || !Number.isFinite(offset) || Math.abs(offset) <= 0.08) return 0;
  return -Math.sign(offset) * Math.min(1, (Math.abs(offset) - 0.08) / 0.37);
}

export function stepJump(height: number, velocity: number, dt: number) {
  const seconds = Math.max(0, Math.min(0.05, Number.isFinite(dt) ? dt : 0));
  const next = Math.max(0, height + velocity * seconds - 4.9 * seconds * seconds);
  return { height: next, velocity: next > 0 ? velocity - 9.8 * seconds : 0 };
}
