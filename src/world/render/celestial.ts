/** Low-precision offline ephemeris, referenced to Seoul (no location permission). */
export type Vec3 = [number, number, number];
export interface CelestialSky {
  sun: Vec3;
  moon: Vec3;
  night: number;
  twilight: number;
  moonLit: number;
}
const rad = Math.PI / 180;
const sin = (deg: number) => Math.sin(deg * rad);
const cos = (deg: number) => Math.cos(deg * rad);
const clamp = (value: number) => Math.max(0, Math.min(1, value));
function smooth(a: number, b: number, value: number) {
  const t = clamp((value - a) / (b - a));
  return t * t * (3 - 2 * t);
}

export function celestialAt(epoch: number): CelestialSky {
  const n = ((Number.isFinite(epoch) ? epoch : 0) / 86400000) - 10957.5;
  const m = 357.529 + 0.98560028 * n;
  const sunLon = 280.459 + 0.98564736 * n + 1.915 * sin(m) + 0.02 * sin(2 * m);
  const l = 218.316 + 13.176396 * n;
  const mm = 134.963 + 13.064993 * n;
  const d = 297.85 + 12.190749 * n;
  const f = 93.272 + 13.22935 * n;
  const moonLon =
    l + 6.289 * sin(mm) + 1.274 * sin(2 * d - mm) + 0.658 * sin(2 * d) +
    0.214 * sin(2 * mm) - 0.186 * sin(m);
  const moonLat = 5.128 * sin(f) + 0.28 * sin(mm + f) + 0.277 * sin(mm - f) + 0.173 * sin(2 * d - f);
  const e = 23.439 - 0.00000036 * n;
  const sidereal = (280.46061837 + 360.98564736629 * n + 126.978) * rad;
  const lat = 37.5665 * rad;
  function horizontal(lon: number, latitude: number): Vec3 {
    const x = cos(latitude) * cos(lon);
    const y = cos(latitude) * sin(lon) * cos(e) - sin(latitude) * sin(e);
    const z = cos(latitude) * sin(lon) * sin(e) + sin(latitude) * cos(e);
    const ra = Math.atan2(y, x);
    const dec = Math.asin(Math.max(-1, Math.min(1, z)));
    const h = sidereal - ra;
    const east = -Math.cos(dec) * Math.sin(h);
    const north = Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.cos(h) * Math.sin(lat);
    const up = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(h) * Math.cos(lat);
    return [east, -north, up];
  }
  const sun = horizontal(sunLon, 0);
  const moon = horizontal(moonLon, moonLat);
  const elevation = Math.asin(sun[2]) / rad;
  return {
    sun,
    moon,
    night: 1 - smooth(-12, 4, elevation),
    twilight: smooth(-12, -2, elevation) * (1 - smooth(0, 15, elevation)),
    moonLit: (1 - cos(moonLon - sunLon) * cos(moonLat)) / 2,
  };
}
