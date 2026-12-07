import { describe, expect, it } from 'vitest';
import { createAdaptiveQuality, renderSize } from '../../src/world/render/quality.ts';

describe('world render quality', () => {
  it('scales the buffer without changing aspect or exceeding the original cap', () => {
    expect(renderSize(960, 540, 1, 'balanced')).toEqual({ width: 960, height: 540 });
    expect(renderSize(960, 540, 1, 'low')).toEqual({ width: 576, height: 324 });
    expect(renderSize(2000, 1000, 3, 'high')).toEqual({ width: 1600, height: 800 });
    expect(renderSize(1280, 900, 1, 'balanced')).toEqual({ width: 960, height: 675 });
    expect(renderSize(390, 844, 3, 'balanced')).toEqual({ width: 333, height: 720 });
  });

  it('uses a finite safe buffer for invalid resize and device-pixel inputs', () => {
    expect(renderSize(0, 0, 1, 'balanced')).toEqual({ width: 2, height: 2 });
    expect(renderSize(Infinity, 540, 1, 'balanced')).toEqual({ width: 2, height: 2 });
    expect(renderSize(960, 540, -1, 'balanced')).toEqual({ width: 960, height: 540 });
    expect(renderSize(960, 540, NaN, 'low')).toEqual({ width: 576, height: 324 });
  });

  it('ignores idle time and recovers only after three good windows', () => {
    const quality = createAdaptiveQuality();
    let now = 0;
    for (let i = 0; i < 80; i += 1) {
      now += 80;
      expect(quality.observe(now, false)).toBeNull();
    }
    expect(quality.observe(now, true)).toBeNull();
    for (let i = 0; i < 11; i += 1) {
      now += 60;
      expect(quality.observe(now, true)).toBeNull();
    }
    now += 60;
    expect(quality.observe(now, true)).toBe('low');
    // The transition discards old cadence, so the next frame establishes a baseline.
    now += 33;
    expect(quality.observe(now, true)).toBeNull();
    for (let i = 0; i < 89; i += 1) {
      now += 33;
      expect(quality.observe(now, true)).toBeNull();
    }
    now += 33;
    expect(quality.observe(now, true)).toBe('balanced');
  });

  it('resuming from a hidden tab preserves the selected automatic tier', () => {
    const quality = createAdaptiveQuality();
    quality.observe(0, true);
    for (let i = 1; i <= 12; i += 1) quality.observe(i * 60, true);
    quality.suspend();
    expect(quality.observe(100000, true)).toBeNull();
    for (let i = 1; i < 90; i += 1) {
      expect(quality.observe(100000 + i * 33, true)).toBeNull();
    }
    expect(quality.observe(100000 + 90 * 33, true)).toBe('balanced');
  });
  it('responds quickly to sustained load without reacting to a single stall', () => {
    const quality = createAdaptiveQuality();
    let now = 0;
    quality.observe(now, true);
    for (let i = 1; i <= 30; i += 1) {
      now += i === 6 ? 200 : 33;
      expect(quality.observe(now, true)).toBeNull();
    }
    for (let i = 0; i < 3; i += 1) {
      now += 33;
      expect(quality.observe(now, true)).toBeNull();
    }
    for (let i = 1; i <= 8; i += 1) {
      now += 70;
      expect(quality.observe(now, true)).toBeNull();
    }
    expect(quality.observe(now + 70, true)).toBe('low');
  });
});
