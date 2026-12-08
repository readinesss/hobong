import { TICK_SECONDS } from './loop.ts';
import { flightPitchRate, type AirState } from './world-flight.ts';

export const LEVEL_READOUT = { pitch: 0, bank: 0, vertical: 0 };
export type FlightReadout = typeof LEVEL_READOUT;

/** Manual input wins; a held altitude never follows the camera's viewing angle. */
export function verticalCommand(
  altitude: number,
  target: number | null,
  hold: boolean,
  manual: number,
  pitch: number,
  moving: boolean,
) {
  if (manual) return manual;
  if (target !== null) return Math.max(-1, Math.min(1, (target - altitude) / (6 * TICK_SECONDS)));
  return hold ? 0 : flightPitchRate(pitch, moving);
}

/** Flight-path angles use actual simulated displacement, not camera or requested altitude. */
export function flightReadout(before: AirState, after: AirState, dt: number): FlightReadout {
  if (!Number.isFinite(dt) || dt <= 0) return LEVEL_READOUT;
  const dx = after.x - before.x;
  const dy = after.y - before.y;
  const dz = after.altitude - before.altitude;
  if (![dx, dy, dz].every(Number.isFinite)) return LEVEL_READOUT;
  const horizontal = Math.hypot(dx, dy);
  const vertical = Math.round((dz / dt) * 10) / 10 || 0;
  const pitch = vertical === 0 ? 0 : Math.round((Math.atan2(dz, horizontal) * 180) / Math.PI);
  const ax = before.vx ?? 0;
  const ay = before.vy ?? 0;
  const bx = after.vx ?? 0;
  const by = after.vy ?? 0;
  const turn =
    Math.hypot(ax, ay) > 0.1 && Math.hypot(bx, by) > 0.1
      ? Math.atan2(ay * bx - ax * by, ax * bx + ay * by)
      : 0;
  const bankAngle = Math.max(-0.4, Math.min(0.4, (-turn * 0.08) / dt));
  const bank = Math.round((bankAngle * 180) / Math.PI) || 0;
  return { pitch, bank, vertical };
}
