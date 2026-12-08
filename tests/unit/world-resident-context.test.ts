import { describe, expect, it } from 'vitest';
import {
  residentCanGreet,
  residentGroundPlayer,
  residentStep,
} from '../../src/world/core/world-resident.ts';

describe('resident ground context', () => {
  const neighbor = { x: 3, y: 4 };
  const player = { x: 2, y: 4 };

  it('keeps ground greetings but excludes flight, perches and interiors', () => {
    expect(residentCanGreet(residentGroundPlayer(player, false, false, false), neighbor)).toBe(true);
    const contexts = [
      [true, false, false],
      [false, true, false],
      [false, false, true],
    ] as const;
    for (const context of contexts) {
      expect(residentCanGreet(residentGroundPlayer(player, ...context), neighbor)).toBe(false);
    }
  });

  it('does not block a resident destination with the last safe ground tile', () => {
    const stop = { x: 5, y: 3 };
    expect(residentStep(neighbor, 1, stop).point).toEqual(neighbor);
    const airborne = residentGroundPlayer(stop, true, false, false);
    expect(residentStep(neighbor, 1, airborne).point).not.toEqual(neighbor);
  });
});
