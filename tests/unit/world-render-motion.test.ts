import { describe, expect, it } from 'vitest';
import {
  angleStep,
  approachDistance,
  delightActive,
  delightAt,
  smoothing,
  visualDelta,
} from '../../src/world/render/motion.ts';

describe('render motion', () => {
  it('interpolates the same camera target over one second at 10, 30 and 60 fps', () => {
    const move = (fps: number) => {
      let value = 0;
      for (let i = 0; i < fps; i += 1) {
        value += (1 - value) * smoothing(1 / fps, false);
      }
      return value;
    };
    expect(move(10)).toBeCloseTo(move(60), 10);
    expect(move(30)).toBeCloseTo(move(60), 10);
    expect(visualDelta(200, 100)).toBe(0.1);
    expect(visualDelta(2000, 100)).toBe(0.15);
    expect(visualDelta(2000, 0)).toBe(0);
    expect(visualDelta(100, 200)).toBe(0);
  });

  it('takes the short arc and immediately avoids a camera obstacle', () => {
    expect(angleStep(Math.PI - 0.1, -Math.PI + 0.1, 0.5)).toBeCloseTo(Math.PI);
    expect(approachDistance(8, 3, 0.1)).toBe(3);
    expect(approachDistance(3, 8, 0.1)).toBe(3.5);
    expect(smoothing(0, true)).toBe(1);
  });

  it('keeps the delight animation alive at its zero-amplitude first frame', () => {
    expect(delightAt(0)).toBe(0);
    expect(delightActive(0)).toBe(true);
    expect(delightAt(120)).toBe(1);
    expect(delightAt(1375)).toBe(0.5);
    expect(delightAt(1500)).toBe(0);
    expect(delightActive(1500)).toBe(false);
  });
});
