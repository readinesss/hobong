import { describe, expect, it } from 'vitest';
import { airStart } from '../../src/world/core/world-flight.ts';
import {
  flightReadout,
  LEVEL_READOUT,
  verticalCommand,
} from '../../src/world/core/flight-instruments.ts';

describe('flight instruments', () => {
  it('holds level independently of the camera and permits manual override', () => {
    expect(verticalCommand(15, null, true, 0, -0.5, true)).toBe(0);
    expect(verticalCommand(15, null, true, 0, 0.3, true)).toBe(0);
    expect(verticalCommand(15, null, false, 0, -0.5, true)).toBe(1);
    expect(verticalCommand(15, 20, true, -1, 0, true)).toBe(-1);
    expect(verticalCommand(15, 15, true, 0, -0.5, true)).toBe(0);
    expect(verticalCommand(15, 15.1, true, 0, 0, false)).toBeCloseTo(0.5);
  });

  it('reports actual climb, descent, level and opposite turn directions', () => {
    const air = airStart({ x: 3, y: 3 });
    expect(flightReadout(air, { ...air, x: 4 }, 0.2)).toEqual(LEVEL_READOUT);
    expect(flightReadout(air, { ...air, altitude: air.altitude + 0.6 }, 0.1)).toEqual({
      pitch: 90,
      bank: 0,
      vertical: 6,
    });
    expect(flightReadout(air, { ...air, altitude: air.altitude - 0.6 }, 0.1).pitch).toBe(-90);
    const before = { ...air, vx: 0, vy: 1 };
    const right = flightReadout(before, { ...air, vx: 1, vy: 0 }, 0.1).bank;
    const left = flightReadout(before, { ...air, vx: -1, vy: 0 }, 0.1).bank;
    expect(right).not.toBe(0);
    expect(left).toBe(-right);
    expect(flightReadout(air, air, 0)).toEqual(LEVEL_READOUT);
  });
});
