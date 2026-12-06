/** Visual interpolation only. Never changes simulation, collision or saved coordinates. */
export function visualDelta(now: number, previous: number) {
  if (!Number.isFinite(now) || !Number.isFinite(previous) || previous <= 0 || now < previous)
    return 0;
  // Bounded catch-up for slow frames; no jump after a suspended tab.
  return Math.min(0.15, (now - previous) / 1000);
}
export function smoothing(dt: number, reduced: boolean) {
  return reduced ? 1 : 1 - Math.exp(-Math.max(0, dt) * 14);
}
export function angleStep(from: number, to: number, weight: number) {
  return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * weight;
}
export function approachDistance(current: number, clear: number, weight: number) {
  return Math.min(clear, current + (clear - current) * weight);
}
export function delightAt(elapsed: number) {
  return Math.min(1, Math.max(0, elapsed / 120), Math.max(0, (1500 - elapsed) / 250));
}
export function delightActive(elapsed: number) {
  return elapsed >= 0 && elapsed < 1500;
}

/** Long ground jumps are relocations, not walks through intervening scenery. */
export function travelWeight(length: number, dt: number, flying: boolean, reduced: boolean) {
  const relocated = !flying && length > 2.5;
  const weight =
    relocated || reduced
      ? 1
      : flying
        ? smoothing(dt, false)
        : Math.min(smoothing(dt, false), (dt * 3.8) / (length || 1));
  return { weight, relocated };
}

/** World actors share the same bridge deck height; the room has its own rug. */
export function surfaceHeight(tile: string | undefined, indoors = false) {
  return indoors ? 0.04 : tile === '+' ? 0.16 : 0;
}
