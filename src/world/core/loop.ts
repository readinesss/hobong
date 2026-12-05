/** Fixed simulation time; wall-clock and DOM are supplied by the host. */
export const TICK_SECONDS = 1 / 30;
export const TICK_MS = TICK_SECONDS * 1000;
export const MAX_CATCH_UP = 5;

export function createFixedLoop() {
  let last: number | null = null;
  let remainder = 0;
  let simulation = 0;

  function reset(now: number) {
    last = Number.isFinite(now) ? now : null;
    remainder = 0;
    simulation = last ?? 0;
  }

  function advance(now: number, paused: boolean, step: (time: number) => void): number {
    if (!Number.isFinite(now) || last === null || paused || now < last) {
      reset(now);
      return 0;
    }
    const elapsed = now - last;
    last = now;
    // Drop excess stall time rather than teleport. Keep a fractional tick.
    const budget = MAX_CATCH_UP * TICK_MS;
    if (elapsed > budget) {
      simulation += elapsed - budget;
      remainder += budget;
    } else remainder += elapsed;
    let count = 0;
    while (remainder + 1e-7 >= TICK_MS && count < MAX_CATCH_UP) {
      remainder = Math.max(0, remainder - TICK_MS);
      simulation += TICK_MS;
      step(simulation);
      count += 1;
    }
    return count;
  }

  return { reset, advance };
}
