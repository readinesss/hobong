import { describe, expect, it } from 'vitest';
import { createFixedLoop, TICK_MS } from '../../src/world/core/loop.ts';
import { stepAir, stepGround } from '../../src/world/core/actions.ts';
import { airStart } from '../../src/world/core/world-flight.ts';
import { SPAWN } from '../../src/world/core/world.ts';

describe('30Hz world movement', () => {
  it('runs exactly 600 ticks independent of 15/30/60Hz host cadence', () => {
    function run(hz: number) {
      const loop = createFixedLoop();
      loop.reset(0);
      let count = 0;
      let ground = { ...SPAWN };
      let air = airStart(SPAWN);
      for (let frame = 1; frame <= hz * 20; frame += 1) {
        loop.advance((frame * 1000) / hz, false, () => {
          const stick = { x: count < 300 ? 1 : -1, y: 0 };
          ground = stepGround(ground, stick, 0).position;
          air = stepAir(air, { kind: 'stick', value: stick }, 0, count < 100 ? 1 : 0);
          count += 1;
        });
      }
      return { count, ground, air };
    }
    const reference = run(30);
    expect(reference.count).toBe(600);
    expect(run(15)).toEqual(reference);
    expect(run(60)).toEqual(reference);
  });

  it('limits stalls to five steps and never catches up hidden time', () => {
    const loop = createFixedLoop();
    const times: number[] = [];
    const step = (now: number) => times.push(now);
    loop.reset(0);
    expect(loop.advance(10000, false, step)).toBe(5);
    expect(loop.advance(20000, true, step)).toBe(0);
    expect(loop.advance(20000 + TICK_MS, false, step)).toBe(1);
    expect(times).toHaveLength(6);
  });

  it('ignores invalid or backwards clocks and clears the partial tick on reset', () => {
    const loop = createFixedLoop();
    const step = () => {
      throw new Error('unexpected tick');
    };
    loop.reset(100);
    expect(loop.advance(110, false, step)).toBe(0);
    loop.reset(110);
    expect(loop.advance(130, false, step)).toBe(0);
    expect(loop.advance(90, false, step)).toBe(0);
    expect(loop.advance(Number.NaN, false, step)).toBe(0);
  });
});
