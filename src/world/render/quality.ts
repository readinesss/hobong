export type QualityTier = 'low' | 'balanced' | 'high';
export type QualityMode = QualityTier | 'auto';

/** Keep the canvas CSS dimensions unchanged; only the render buffer is scaled. */
export function renderSize(w: number, h: number, dpr: number, tier: QualityTier) {
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0)
    return { width: 2, height: 2 };
  const density = Number.isFinite(dpr) && dpr > 0 ? dpr : 1;
  const maxWidth = tier === 'high' ? 1600 : 960;
  const maxHeight = tier === 'high' ? 1200 : 720;
  const cap = Math.min(density, 1.5, maxWidth / w, maxHeight / h);
  const ratio = cap * (tier === 'low' ? 0.6 : 1);
  return {
    width: Math.max(2, Math.round(w * ratio)),
    height: Math.max(2, Math.round(h * ratio)),
  };
}

/** Measure active rendered frame cadence, not idle throttling or background time. */
export function createAdaptiveQuality() {
  let tier: QualityTier = 'balanced';
  let last: number | null = null;
  let samples: number[] = [];
  let goodWindows = 0;
  function suspend() {
    last = null;
    samples = [];
    goodWindows = 0;
  }
  function reset() {
    tier = 'balanced';
    suspend();
  }
  function observe(now: number, active: boolean): QualityTier | null {
    if (!active || !Number.isFinite(now) || (last !== null && now <= last)) {
      last = null;
      samples = [];
      goodWindows = 0;
      return null;
    }
    if (last !== null) samples.push(Math.min(250, now - last));
    last = now;
    // Sustained slow frames deserve a fast response; isolated stalls do not.
    if (
      tier === 'balanced' &&
      samples.length >= 12 &&
      samples.slice(-12).filter((ms) => ms > 50).length >= 9
    ) {
      tier = 'low';
      suspend();
      return tier;
    }
    if (samples.length < 30) return null;
    const ordered = samples.sort((a, b) => a - b);
    const p90 = ordered[26]!;
    samples = [];
    if (tier === 'balanced' && p90 > 50) {
      tier = 'low';
      suspend();
      return tier;
    }
    if (tier === 'low') {
      goodWindows = p90 <= 36 ? goodWindows + 1 : 0;
      if (goodWindows >= 3) {
        tier = 'balanced';
        goodWindows = 0;
        return tier;
      }
    }
    return null;
  }
  return { reset, suspend, observe };
}
