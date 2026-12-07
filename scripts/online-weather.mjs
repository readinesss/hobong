// Hosted variants only; downloaded HTML retains its zero-network CSP.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

function hostedWeatherBridge() {
  if (
    location.protocol !== 'https:' &&
    location.hostname !== 'localhost' &&
    location.hostname !== '127.0.0.1'
  )
    return;
  document.documentElement.dataset.liveWeather = 'true';
  let active = false;
  let enabled = false;
  let selected = null;
  let pending = null;
  let interval;
  let generation = 0;
  const emit = (detail) => window.dispatchEvent(new CustomEvent('hobong-weather-data', { detail }));
  const refresh = async () => {
    if (!active || !enabled || !selected || pending || document.hidden) return;
    const token = generation;
    const abort = new AbortController();
    pending = abort;
    const deadline = setTimeout(() => abort.abort(), 22000);
    try {
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.search = new URLSearchParams({
        latitude: selected.latitude.toFixed(2),
        longitude: selected.longitude.toFixed(2),
        current: 'temperature_2m,weather_code,cloud_cover,is_day,wind_speed_10m,wind_direction_10m',
      }).toString();
      const response = await fetch(url, {
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: abort.signal,
      });
      if (!response.ok) throw new Error('weather unavailable');
      const { current } = await response.json();
      if (active && token === generation)
        emit({
          code: current.weather_code,
          temperature: current.temperature_2m,
          cloud: current.cloud_cover,
          isDay: current.is_day === 1,
          updated: Date.now(),
          latitude: Number(position.coords.latitude.toFixed(1)),
          longitude: Number(position.coords.longitude.toFixed(1)),
          windSpeed: current.wind_speed_10m,
          windDirection: current.wind_direction_10m,
        });
    } catch {
      if (active && token === generation) emit(null);
    } finally {
      clearTimeout(deadline);
      if (pending === abort) pending = null;
    }
  };
  function cancel() {
    generation += 1;
    pending?.abort();
    pending = null;
    clearInterval(interval);
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void refresh();
  });
  window.addEventListener('hobong-weather-active', (event) => {
    active = event.detail === true;
    cancel();
    // Every mount requires a fresh request from the current saved choice.
    enabled = false;
    selected = null;
  });
  window.addEventListener('hobong-weather-request', (event) => {
    if (!active) return;
    const { latitude, longitude } = event.detail ?? {};
    if (
      !Number.isFinite(latitude) ||
      !Number.isFinite(longitude) ||
      latitude < 33 ||
      latitude > 39 ||
      longitude < 124 ||
      longitude > 132
    )
      return;
    cancel();
    selected = { latitude, longitude };
    enabled = true;
    void refresh();
    clearInterval(interval);
    interval = setInterval(refresh, 900000);
  });
  window.addEventListener('hobong-weather-disable', () => {
    enabled = false;
    selected = null;
    cancel();
  });
}

const source = '(' + hostedWeatherBridge.toString() + ')();';
const hash = createHash('sha256').update(source, 'utf8').digest('base64');
for (const [input, output] of [
  ['dist/hobong.html', 'dist/index-online.html'],
  ['dist/hobong-world.html', 'dist/world-online.html'],
]) {
  const offline = readFileSync(input, 'utf8');
  if (!offline.includes("connect-src 'none'") || !offline.includes('script-src '))
    throw new Error('offline CSP missing');
  const hosted = offline
    .replace("connect-src 'none'", 'connect-src https://api.open-meteo.com')
    .replace('script-src ', `script-src 'sha256-${hash}' `)
    .replace('</head>', `<script>${source}</script></head>`)
    .replace(
      '외부로 아무것도 보내지 않습니다(아래 CSP로 차단).',
      '온라인판은 동의한 경우에만 대략적인 지역의 날씨를 조회합니다.',
    );
  if (hosted === offline || !hosted.includes(source)) throw new Error('weather bridge missing');
  writeFileSync(output, hosted);
}
