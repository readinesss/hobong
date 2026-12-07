import type { QualityTier } from './quality.ts';

/** Only visual pose sampling is throttled; movement and game state keep their own cadence. */
export function residentPoseInterval(distance: number, engaged: boolean, tier: QualityTier) {
  if (engaged || !Number.isFinite(distance) || distance < 0) return 0;
  if (distance < (tier === 'low' ? 10 : 14)) return 0;
  if (distance < (tier === 'low' ? 20 : 26)) return 100;
  return 160;
}

export function residentPoseDue(now: number, last: number, interval: number, force: boolean) {
  return force || !Number.isFinite(last) || now < last || now - last >= interval;
}
