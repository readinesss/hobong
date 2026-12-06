import { describe, expect, it } from 'vitest';
import { createAdaptiveQuality, renderSize } from '../../src/world/render/quality.ts';

describe('world render quality', () => {
  it('scales the buffer without changing aspect or exceeding the original cap', () => {
    expect(renderSize(960, 540, 1, 'balanced')).toEqual({ width: 960, height: 540 });
    expect(renderSize(960, 540, 1, 'low')).toEqual({ width: 576, height: 324 });
    expect(renderSize(2000, 1000, 3, 'high')).toEqual({ width: 1600, height: 800 });
  });

  it('ignores idle time and recovers only after three good windows', () => {
    const quality = createAdaptiveQuality();
    let now = 0;
    for (let i = 0; i < 80; i += 1) {
      now += 80;
      expect(quality.observe(now, false)).toBeNull();
    }
    expect(quality.observe(now, true)).toBeNull();
    for (let i = 0; i < 29; i += 1) {
      now += 60;
      expect(quality.observe(now, true)).toBeNull();
    }
    now += 60;
    expect(quality.observe(now, true)).toBe('low');
    for (let i = 0; i < 89; i += 1) {
      now += 33;
      expect(quality.observe(now, true)).toBeNull();
    }
    now += 33;
    expect(quality.observe(now, true)).toBe('balanced');
  });
});
