import { describe, expect, it } from 'vitest';
import { readLocalWeather, weatherKind } from '../../src/world/render/weather.ts';

describe('local weather', () => {
  it('accepts only bounded weather data', () => {
    const sample = { code: 71, temperature: -3.5, cloud: 95, isDay: false, updated: 1000 };
    expect(readLocalWeather(sample)).toEqual(sample);
    expect(readLocalWeather({ ...sample, temperature: NaN })).toBeNull();
    expect(readLocalWeather({ ...sample, cloud: 101 })).toBeNull();
    expect(readLocalWeather({ ...sample, isDay: 1 })).toBeNull();
    expect(readLocalWeather(null)).toBeNull();
  });

  it('distinguishes WMO precipitation and fog categories', () => {
    expect([0, 2, 45, 61, 85, 95].map(weatherKind)).toEqual([
      'clear',
      'cloud',
      'fog',
      'rain',
      'snow',
      'storm',
    ]);
  });
});
