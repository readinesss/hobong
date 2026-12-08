import { WORLD_MAP } from '../../lib/game/world.ts';
import type { Mesh } from '../../lib/game/world-mesh.ts';
import type { LocalWeather } from './weather.ts';
import { weatherKind } from './weather.ts';

export const PRECIPITATION_CAPACITY = 150 * 36;

const fract = (v: number) => v - Math.floor(v);
const hash = (n: number) => fract(Math.sin(n * 12.9898 + 78.233) * 43758.5453);
/** Terminal-velocity fall under gravity and linear drag. */
export function fallDistance(seconds: number, terminal: number) {
  const t = Math.max(0, seconds);
  const k = 9.8 / terminal;
  return terminal * (t - (1 - Math.exp(-k * t)) / k);
}
/** Bounded world-space precipitation; drops stop at the actual bridge/ground/water surface. */
export function precipitationMesh(
  weather: LocalWeather | null,
  actor: { x: number; y: number; z: number },
  time: number,
  quality: number,
  scratch?: Float32Array,
): Mesh {
  const kind = weather ? weatherKind(weather.code) : 'clear';
  if (!weather || !['rain', 'snow', 'storm'].includes(kind) || actor.z > 32)
    return scratch ? scratch.subarray(0, 0) : new Float32Array(0);
  const snow = kind === 'snow';
  const count = quality > 1.5 ? 150 : quality > 0.5 ? 90 : 48;
  const speed = snow ? 1.4 : 8;
  const wind = Math.min(12, (weather.windSpeed ?? 5) / 3.6);
  const angle = ((weather.windDirection ?? 45) * Math.PI) / 180;
  const wx = -Math.sin(angle) * wind;
  const wy = Math.cos(angle) * wind;
  const capacity = count * 36;
  const out = scratch && scratch.length >= capacity ? scratch : new Float32Array(capacity);
  let offset = 0;
  const red = snow ? 0.93 : 0.65;
  const green = snow ? 0.96 : 0.8;
  const blue = snow ? 1 : 0.94;
  function vertex(x: number, y: number, z: number) {
    out[offset++] = x;
    out[offset++] = y;
    out[offset++] = z;
    out[offset++] = red;
    out[offset++] = green;
    out[offset++] = blue;
  }
  for (let i = 0; i < count; i += 1) {
    const duration = snow ? 9 : 2.6;
    const age = fract(time / duration + hash(i + 911)) * duration;
    const originX = Math.floor(actor.x / 8) * 8 + (hash(i + 13) - 0.25) * 16;
    const originY = Math.floor(actor.y / 8) * 8 + (hash(i + 71) - 0.25) * 16;
    const x = originX + wx * age * 0.65;
    const y = originY + wy * age * 0.65;
    const tile = WORLD_MAP[Math.floor(y)]?.[Math.floor(x)];
    if (!tile) continue;
    const floor = tile === '+' ? 0.16 : tile === '~' ? -0.13 : tile === '#' ? 2.3 : 0;
    const z = Math.min(32, actor.z + 9) - fallDistance(age, speed);
    if (z <= floor || Math.abs(x - actor.x) > 9 || Math.abs(y - actor.y) > 9) continue;
    const radius = snow ? 0.035 : 0.009;
    const length = snow ? 0.055 : 0.24;
    const tipX = x + wx * 0.02;
    const tipY = y + wy * 0.02;
    vertex(x - radius, y, z);
    vertex(x + radius, y, z);
    vertex(tipX, tipY, z + length);
    vertex(x, y - radius, z);
    vertex(x, y + radius, z);
    vertex(tipX, tipY, z + length);
  }
  return out.subarray(0, offset);
}
