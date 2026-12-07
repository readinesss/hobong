import { describe, expect, it } from 'vitest';
import { REGIONS, nearestRegion, parseRegion } from '../../src/world/geo/region.ts';

describe('regional play privacy', () => {
  it('accepts only known representative areas and strips any extra coordinates', () => {
    expect(REGIONS).toHaveLength(17);
    expect(
      parseRegion(
        JSON.stringify({
          version: 1,
          region: 'seoul',
          mode: 'device',
          weather: true,
          lat: 37.5,
          lon: 127,
        }),
      ),
    ).toEqual({ version: 1, region: 'seoul', mode: 'device', weather: true });
    expect(
      parseRegion('{"version":1,"region":"unknown","mode":"manual","weather":false}'),
    ).toBeNull();
    expect(
      parseRegion('{"version":1,"region":"seoul","mode":"manual","weather":"yes"}'),
    ).toBeNull();
  });
  it('selects the closest representative point without persisting GPS', () => {
    for (const r of REGIONS) expect(nearestRegion(r.lat, r.lon)?.id).toBe(r.id);
    expect(nearestRegion(NaN, 127)).toBeUndefined();
    expect(nearestRegion(0, 0)).toBeUndefined();
  });
});
