import { TICK_SECONDS } from './loop.ts';
import { groundTile, walkAnalog } from './world-analog.ts';
import { airCruise, airStick, type AirState } from './world-flight.ts';
import type { Direction, Point } from './world.ts';

export type MoveInput =
  | { kind: 'stick'; value: Point }
  | { kind: 'keys'; value: readonly Direction[] };

/** Fixed-tick movement with the existing collision and camera-relative controls. */
export function stepGround(position: Point, stick: Point, angle: number) {
  const next = walkAnalog(position, stick, angle, TICK_SECONDS);
  return { position: next, tile: groundTile(next) };
}

export function stepAir(state: AirState, input: MoveInput, angle: number, rise = 0): AirState {
  return input.kind === 'stick'
    ? airStick(state, input.value, TICK_SECONDS, rise, angle)
    : airCruise(state, input.value, TICK_SECONDS, rise, angle);
}
