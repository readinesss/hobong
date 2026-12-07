/** Low-order astronomical ephemeris for game rendering, not navigation.
 * Orbital elements and principal perturbations: Paul Schlyter,
 * https://www.stjarnhimlen.se/comp/ppcomp.html
 * World axes: +x east, +y south, +z zenith. UTC input, no network. */
type V = [number, number, number];
const rad = Math.PI / 180;
const sin = (d: number) => Math.sin(d * rad);
const cos = (d: number) => Math.cos(d * rad);
const deg = (r: number) => r / rad;
const clamp = (n: number) => Math.max(0, Math.min(1, n));

export interface CelestialSky {
  sun: V;
  moon: V;
  daylight: number;
  twilight: number;
  moonLit: number;
  sunAltitude: number;
}
function trueAnomaly(m: number, e: number) {
  const mean = (((m % 360) + 360) % 360) * rad;
  let eccentric = mean;
  for (let i = 0; i < 5; i += 1)
    eccentric -= (eccentric - e * Math.sin(eccentric) - mean) / (1 - e * Math.cos(eccentric));
  return deg(Math.atan2(Math.sqrt(1 - e * e) * Math.sin(eccentric), Math.cos(eccentric) - e));
}
function horizontal(lon: number, lat: number, obliquity: number, lst: number, site: number) {
  const x = cos(lon) * cos(lat);
  const y = sin(lon) * cos(lat) * cos(obliquity) - sin(lat) * sin(obliquity);
  const z = sin(lon) * cos(lat) * sin(obliquity) + sin(lat) * cos(obliquity);
  const ha = lst - deg(Math.atan2(y, x));
  const dec = deg(Math.asin(Math.max(-1, Math.min(1, z))));
  const south = cos(ha) * cos(dec) * sin(site) - sin(dec) * cos(site);
  const east = -sin(ha) * cos(dec);
  const up = cos(ha) * cos(dec) * cos(site) + sin(dec) * sin(site);
  return [east, south, up] as V;
}
export function realSky(utc: number, latitude = 37.6, longitude = 127): CelestialSky {
  if (!Number.isFinite(utc)) utc = Date.UTC(2000, 0, 1, 12);
  const site = Number.isFinite(latitude) ? Math.max(-90, Math.min(90, latitude)) : 37.6;
  const east = Number.isFinite(longitude) ? Math.max(-180, Math.min(180, longitude)) : 127;
  const d = (utc - Date.UTC(1999, 11, 31)) / 86400000;
  const obliquity = 23.4393 - 3.563e-7 * d;
  const ms = 356.047 + 0.9856002585 * d;
  const ws = 282.9404 + 4.70935e-5 * d;
  const sunLon = ws + trueAnomaly(ms, 0.016709 - 1.151e-9 * d);
  const lst = 280.46061837 + 360.98564736629 * (d - 1.5) + east;
  const sun = horizontal(sunLon, 0, obliquity, lst, site);
  const node = 125.1228 - 0.0529538083 * d;
  const wm = 318.0634 + 0.1643573223 * d;
  const mm = 115.3654 + 13.0649929509 * d;
  const v = trueAnomaly(mm, 0.0549) + wm;
  const mx = cos(node) * cos(v) - sin(node) * sin(v) * cos(5.1454);
  const my = sin(node) * cos(v) + cos(node) * sin(v) * cos(5.1454);
  const mz = sin(v) * sin(5.1454);
  const elong = mm + wm + node - ms - ws;
  const f = mm + wm;
  const moonLon =
    deg(Math.atan2(my, mx)) -
    1.274 * sin(mm - 2 * elong) +
    0.658 * sin(2 * elong) -
    0.186 * sin(ms);
  const moonLat = deg(Math.asin(mz)) - 0.173 * sin(f - 2 * elong);
  const moonGeo = horizontal(moonLon, moonLat, obliquity, lst, site);
  // Approximate topocentric parallax using mean lunar distance.
  const moon: V = [moonGeo[0], moonGeo[1], moonGeo[2] - 1 / 60.27];
  const norm = Math.hypot(...moon) || 1;
  const sunAltitude = deg(Math.asin(Math.max(-1, Math.min(1, sun[2]))));
  const day = clamp((sunAltitude + 9) / 15);
  return {
    sun,
    moon: [moon[0] / norm, moon[1] / norm, moon[2] / norm],
    daylight: day * day * (3 - 2 * day),
    twilight: clamp(1 - Math.abs(sunAltitude + 1) / 12),
    moonLit: clamp((1 - cos(sunLon - moonLon) * cos(moonLat)) / 2),
    sunAltitude,
  };
}

export function seasonAt(utc: number, longitude = 127, latitude = 37.6) {
  const month = new Date(utc + longitude * 240000).getUTCMonth();
  const northern =
    month >= 2 && month <= 4 ? 0 : month <= 7 && month >= 5 ? 1 : month >= 8 && month <= 10 ? 2 : 3;
  return (['spring', 'summer', 'autumn', 'winter'] as const)[
    (northern + (latitude < 0 ? 2 : 0)) % 4
  ]!;
}
