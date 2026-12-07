/** Fixed public representative points, not stored GPS coordinates. */
export const REGIONS = [
  { id: 'seoul', name: '서울', lat: 37.57, lon: 126.98 },
  { id: 'busan', name: '부산', lat: 35.18, lon: 129.08 },
  { id: 'daegu', name: '대구', lat: 35.87, lon: 128.6 },
  { id: 'incheon', name: '인천', lat: 37.46, lon: 126.71 },
  { id: 'gwangju', name: '광주', lat: 35.16, lon: 126.85 },
  { id: 'daejeon', name: '대전', lat: 36.35, lon: 127.38 },
  { id: 'ulsan', name: '울산', lat: 35.54, lon: 129.31 },
  { id: 'sejong', name: '세종', lat: 36.48, lon: 127.29 },
  { id: 'gyeonggi', name: '경기', lat: 37.27, lon: 127.01 },
  { id: 'gangwon', name: '강원', lat: 37.88, lon: 127.73 },
  { id: 'chungbuk', name: '충북', lat: 36.64, lon: 127.49 },
  { id: 'chungnam', name: '충남', lat: 36.66, lon: 126.67 },
  { id: 'jeonbuk', name: '전북', lat: 35.82, lon: 127.15 },
  { id: 'jeonnam', name: '전남', lat: 34.82, lon: 126.46 },
  { id: 'gyeongbuk', name: '경북', lat: 36.58, lon: 128.51 },
  { id: 'gyeongnam', name: '경남', lat: 35.23, lon: 128.68 },
  { id: 'jeju', name: '제주', lat: 33.5, lon: 126.53 },
] as const;
export type RegionId = (typeof REGIONS)[number]['id'];
export type RegionPreference = {
  version: 1;
  region: RegionId;
  mode: 'manual' | 'device';
  weather: boolean;
};
export const REGION_KEY = 'hobong.world.region.v1';
export const REGION_EVENT = 'hobong-world-region';
export function regionOf(id: unknown) {
  return REGIONS.find((r) => r.id === id);
}
export function nearestRegion(lat: number, lon: number) {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < 33 ||
    lat > 39 ||
    lon < 124 ||
    lon > 132
  )
    return undefined;
  return REGIONS.reduce((a, b) => {
    const distance = (r: (typeof REGIONS)[number]) =>
      (r.lat - lat) ** 2 + ((r.lon - lon) * Math.cos((lat * Math.PI) / 180)) ** 2;
    return distance(a) <= distance(b) ? a : b;
  });
}
export function parseRegion(raw: string | null): RegionPreference | null {
  if (!raw || raw.length > 256) return null;
  try {
    const p = JSON.parse(raw) as Record<string, unknown>;
    if (
      p.version !== 1 ||
      !regionOf(p.region) ||
      !['manual', 'device'].includes(String(p.mode)) ||
      typeof p.weather !== 'boolean'
    )
      return null;
    return {
      version: 1,
      region: p.region as RegionId,
      mode: p.mode as RegionPreference['mode'],
      weather: p.weather,
    };
  } catch {
    return null;
  }
}
let memory: RegionPreference | null = null;
let memoryOnly = false;
export function readRegion() {
  if (memoryOnly) return memory;
  try {
    return parseRegion(localStorage.getItem(REGION_KEY));
  } catch {
    return memory;
  }
}
export function saveRegion(p: RegionPreference | null) {
  memory = p;
  let saved = true;
  try {
    if (p) localStorage.setItem(REGION_KEY, JSON.stringify(p));
    else localStorage.removeItem(REGION_KEY);
  } catch {
    saved = false;
  }
  memoryOnly = !saved;
  window.dispatchEvent(new Event(REGION_EVENT));
  return saved;
}
