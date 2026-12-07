export interface LocalWeather {
  code: number;
  temperature: number;
  cloud: number;
  isDay: boolean;
  updated: number;
  latitude?: number;
  longitude?: number;
  windSpeed?: number;
  windDirection?: number;
}

export function readLocalWeather(value: unknown): LocalWeather | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  if (
    typeof v.code !== 'number' ||
    !Number.isInteger(v.code) ||
    v.code < 0 ||
    v.code > 99 ||
    typeof v.temperature !== 'number' ||
    !Number.isFinite(v.temperature) ||
    v.temperature < -100 ||
    v.temperature > 70 ||
    typeof v.cloud !== 'number' ||
    !Number.isFinite(v.cloud) ||
    v.cloud < 0 ||
    v.cloud > 100 ||
    typeof v.isDay !== 'boolean' ||
    typeof v.updated !== 'number' ||
    !Number.isFinite(v.updated) ||
    v.updated <= 0
  )
    return null;
  return {
    code: v.code,
    temperature: v.temperature,
    cloud: v.cloud,
    isDay: v.isDay,
    updated: v.updated,
    ...(typeof v.latitude === 'number' && Number.isFinite(v.latitude) && Math.abs(v.latitude) <= 90
      ? { latitude: Math.round(v.latitude * 10) / 10 }
      : {}),
    ...(typeof v.longitude === 'number' &&
    Number.isFinite(v.longitude) &&
    Math.abs(v.longitude) <= 180
      ? { longitude: Math.round(v.longitude * 10) / 10 }
      : {}),
    ...(typeof v.windSpeed === 'number' &&
    Number.isFinite(v.windSpeed) &&
    v.windSpeed >= 0 &&
    v.windSpeed <= 300
      ? { windSpeed: v.windSpeed }
      : {}),
    ...(typeof v.windDirection === 'number' &&
    Number.isFinite(v.windDirection) &&
    v.windDirection >= 0 &&
    v.windDirection <= 360
      ? { windDirection: v.windDirection }
      : {}),
  };
}

export function weatherKind(code: number) {
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (code === 45 || code === 48) return 'fog';
  if (code >= 1 && code <= 3) return 'cloud';
  return 'clear';
}

export const weatherNames = {
  clear: '맑음',
  cloud: '구름',
  fog: '안개',
  rain: '비',
  snow: '눈',
  storm: '뇌우',
} as const;
