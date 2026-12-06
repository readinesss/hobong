import { describe, expect, it } from 'vitest';
import type { Vec } from '../../src/lib/game/world-leg-ik.ts';
import { createGait, gaitTooFar, stepGait } from '../../src/world/render/gait.ts';

describe('render gait', () => {
  const start: [Vec, Vec] = [
    [0, 0, 0.055],
    [0.2, 0, 0.055],
  ];
  const target: [Vec, Vec] = [
    [0, 0.25, 0.055],
    [0.2, 0.25, 0.055],
  ];

  it('one 150ms frame matches three 50ms substeps', () => {
    const slow = createGait(start);
    const fast = createGait(start);
    const a = stepGait(slow, target, 0.15);
    stepGait(fast, target, 0.05);
    stepGait(fast, target, 0.05);
    const b = stepGait(fast, target, 0.05);
    expect(a).toEqual(b);
    expect(slow).toEqual(fast);
    expect(slow.plants[0].anchor).toEqual(target[0]);
    expect(slow.plants[1].anchor).toEqual(start[1]);
  });

  it('keeps a support foot planted and resets far-away anchors', () => {
    const gait = createGait(start);
    for (let i = 0; i < 30; i += 1) {
      stepGait(gait, target, 0.04);
      expect(gait.plants.filter((foot) => foot.swingTo !== null).length).toBeLessThanOrEqual(1);
    }
    expect(gait.plants.map((foot) => foot.anchor)).toEqual(target);
    expect(gaitTooFar(gait, 0.1, 0.25)).toBe(false);
    expect(gaitTooFar(gait, 2, 2)).toBe(true);
  });
});
