import { describe, expect, it } from 'vitest';
import { realSky, seasonAt } from '../../src/world/render/celestial.ts';

describe('UTC celestial game sky', () => {
  it('places summer sun higher than winter and moves it from east to west', () => {
    const summer = realSky(Date.UTC(2026, 5, 21, 3));
    const winter = realSky(Date.UTC(2026, 11, 21, 3));
    expect(summer.sunAltitude).toBeGreaterThan(72);
    expect(winter.sunAltitude).toBeLessThan(32);
    expect(winter.sunAltitude).toBeGreaterThan(23);
    expect(realSky(Date.UTC(2026, 5, 21, 0)).sun[0]).toBeGreaterThan(0);
    expect(realSky(Date.UTC(2026, 5, 21, 9)).sun[0]).toBeLessThan(0);
    expect(realSky(Date.UTC(2026, 5, 21, 15)).daylight).toBe(0);
  });
  it('keeps sun and moon unit vectors, real lunar phase and continuous light', () => {
    const start = Date.UTC(2026, 0, 1);
    const phases: number[] = [];
    for (let i = 0; i < 720; i += 1) {
      const sky = realSky(start + i * 3600000);
      expect(Math.hypot(...sky.sun)).toBeCloseTo(1, 8);
      expect(Math.hypot(...sky.moon)).toBeCloseTo(1, 8);
      expect(sky.daylight).toBeGreaterThanOrEqual(0);
      expect(sky.daylight).toBeLessThanOrEqual(1);
      phases.push(sky.moonLit);
    }
    expect(Math.min(...phases)).toBeLessThan(0.05);
    expect(Math.max(...phases)).toBeGreaterThan(0.95);
    expect(seasonAt(Date.UTC(2026, 11, 21))).toBe('winter');
    expect(seasonAt(Date.UTC(2026, 11, 21), 127, -30)).toBe('summer');
  });
});
