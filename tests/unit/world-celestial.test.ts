import { describe, expect, it } from 'vitest';
import { celestialAt } from '../../src/world/render/celestial.ts';

describe('offline celestial clock', () => {
  it('raises the noon sun in summer and tracks day/night', () => {
    const summer = celestialAt(Date.parse('2026-06-21T03:30:00Z'));
    const winter = celestialAt(Date.parse('2026-12-21T03:30:00Z'));
    expect(summer.sun[2]).toBeGreaterThan(winter.sun[2] + 0.3);
    expect(summer.night).toBe(0);
    expect(celestialAt(Date.parse('2026-06-21T15:00:00Z')).night).toBe(1);
  });
  it('moves the sun east to west and changes the moon position over days', () => {
    const morning = celestialAt(Date.parse('2026-03-21T00:00:00Z'));
    const evening = celestialAt(Date.parse('2026-03-21T08:00:00Z'));
    expect(morning.sun[0]).toBeGreaterThan(0);
    expect(evening.sun[0]).toBeLessThan(0);
    const later = celestialAt(Date.parse('2026-03-24T00:00:00Z'));
    expect(morning.moon).not.toEqual(later.moon);
    for (const sky of [morning, evening, later]) {
      expect(Math.hypot(...sky.sun)).toBeCloseTo(1);
      expect(Math.hypot(...sky.moon)).toBeCloseTo(1);
      expect(sky.moonLit).toBeGreaterThanOrEqual(0);
      expect(sky.moonLit).toBeLessThanOrEqual(1);
    }
  });
});
