// Hosted variants only; downloaded HTML retains its zero-network CSP.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

function hostedWeatherBridge() {
  if (location.protocol !== 'https:' && location.hostname !== 'localhost') return;
  document.documentElement.dataset.liveWeather = 'true';
  let active = false;
  let enabled = false;
  let busy = false;
  let interval;
  let generation = 0;
  const emit = (detail) => window.dispatchEvent(new CustomEvent('hobong-weather-data', { detail }));
  const refresh = async () => {
    if (!active || !enabled || busy || document.hidden) return;
    busy = true;
    const token = generation;
    const abort = new AbortController();
    const deadline = setTimeout(() => abort.abort(), 22000);
    try {
      const position = await new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: false,
          timeout: 10000,
          maximumAge: 300000,
        }),
      );
      if (!active || token !== generation) return;
      const url = new URL('https://api.open-meteo.com/v1/forecast');
      url.search = new URLSearchParams({
        latitude: position.coords.latitude.toFixed(1),
        longitude: position.coords.longitude.toFixed(1),
        current: 'temperature_2m,weather_code,cloud_cover,is_day',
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
        });
    } catch {
      if (active && token === generation) emit(null);
    } finally {
      clearTimeout(deadline);
      busy = false;
    }
  };
  window.addEventListener('hobong-weather-active', (event) => {
    active = event.detail === true;
    generation += 1;
    clearInterval(interval);
    if (active && enabled) {
      void refresh();
      interval = setInterval(refresh, 900000);
    }
  });
  window.addEventListener('hobong-weather-request', () => {
    if (!active) return;
    enabled = true;
    void refresh();
    clearInterval(interval);
    interval = setInterval(refresh, 900000);
  });
  window.addEventListener('hobong-weather-disable', () => {
    enabled = false;
    generation += 1;
    clearInterval(interval);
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
