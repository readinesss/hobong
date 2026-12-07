import { describe, expect, it } from 'vitest';
import {
  angleStep,
  approachDistance,
  delightActive,
  delightAt,
  idleCuriosity,
  forwardFlightWeight,
  landingContact,
  smoothing,
  surfaceHeight,
  travelWeight,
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

  it('snaps distant ground relocations without interpolating through the map', () => {
    expect(travelWeight(12, 0.016, false, false)).toEqual({ weight: 1, relocated: true });
    expect(travelWeight(1, 0.05, false, false).weight).toBeCloseTo(0.19);
    expect(travelWeight(1, 0.05, false, true).weight).toBe(1);
    expect(travelWeight(12, 0.016, true, false).relocated).toBe(false);
    expect(travelWeight(12, 0.016, true, false).weight).toBeLessThan(1);
  });

  it('uses the bridge deck for both actors but a separate indoor floor', () => {
    expect(surfaceHeight('+')).toBe(0.16);
    expect(surfaceHeight('.')).toBe(0);
    expect(surfaceHeight(undefined)).toBe(0);
    expect(surfaceHeight('+', true)).toBe(0.04);
  });
});

it('curiosity is bounded, quiet outside its interval and distinct near a resident', () => {
  expect(idleCuriosity(0, 1)).toBe(0);
  expect(idleCuriosity(2.9, 1)).toBeCloseTo(-0.1);
  expect(idleCuriosity(2.9, 5)).toBeCloseTo(0.075);
  expect(idleCuriosity(2.9, 2)).toBeCloseTo(-0.0125);
  expect(Math.abs(idleCuriosity(2.9, 1.99) - idleCuriosity(2.9, 2.01))).toBeLessThan(0.006);
  expect(idleCuriosity(13.9, 1)).toBeCloseTo(-0.1);
  expect(idleCuriosity(NaN, 1)).toBe(0);
  expect(idleCuriosity(2.9, -1)).toBe(0);
});

it('distinguishes cruise, hovering, vertical and diagonal flight at different frame rates', () => {
  expect(forwardFlightWeight(0, 0.1, 0.05)).toBe(0);
  expect(forwardFlightWeight(0, 0, 0.05)).toBe(0);
  expect(forwardFlightWeight(0.1, 0, 0.05)).toBe(1);
  expect(forwardFlightWeight(0.1, 0.1, 0.05)).toBeCloseTo(0.5);
  expect(forwardFlightWeight(0.1, -0.1, 0.05)).toBeCloseTo(0.5);
  expect(forwardFlightWeight(0.05, 0.05, 0.025)).toBeCloseTo(0.5);
  expect(forwardFlightWeight(0.1, 0, 0)).toBe(0);
});

it('eases foot contact from final approach to the bridge-relative ground threshold', () => {
  expect(landingContact(0.6)).toBe(0);
  expect(landingContact(0.45)).toBe(0);
  expect(landingContact(0.3)).toBeCloseTo(0.5);
  expect(landingContact(0.15)).toBeCloseTo(1);
  expect(landingContact(0.02)).toBe(1);
  expect(landingContact(NaN)).toBe(0);
});
