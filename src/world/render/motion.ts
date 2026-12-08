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

/** Subtle head-only attention: face a nearby resident or occasionally inspect the scenery. */
export function idleAttention(time: number, heading: number, dx: number, dy: number) {
  if (![time, heading, dx, dy].every(Number.isFinite)) return 0;
  const distance = Math.hypot(dx, dy);
  if (distance >= 0.05 && distance < 3) {
    const target = Math.atan2(dx, dy) - heading;
    const relative = Math.atan2(Math.sin(target), Math.cos(target));
    // The body remains under player control; no impossible head rotation behind the back.
    const near = Math.max(0, Math.min(1, (3 - distance) / 1.5));
    const visible = Math.max(0, Math.cos(relative));
    return -Math.max(-0.32, Math.min(0.32, relative)) * near * visible;
  }
  const phase = (((time % 8) + 8) % 8) / 8;
  // A short, smoothly eased glance, separated by quiet time.
  const pulse = Math.max(0, Math.sin(((phase - 0.2) * Math.PI) / 0.35));
  const side = Math.floor(time / 8) % 2 === 0 ? 1 : -1;
  return phase > 0.2 && phase < 0.55 ? side * 0.14 * pulse * pulse : 0;
}

/** An occasional head tilt at rest; no movement, save mutation or timer of its own. */
export function idleCuriosity(time: number, distance: number) {
  if (!Number.isFinite(time) || !Number.isFinite(distance) || distance < 0) return 0;
  const phase = ((time % 11) + 11) % 11;
  if (phase < 2 || phase > 3.8) return 0;
  const pulse = Math.sin(((phase - 2) / 1.8) * Math.PI);
  const near = Math.max(0, Math.min(1, (2.5 - distance) / 1));
  const blend = near * near * (3 - 2 * near);
  return (0.075 - 0.175 * blend) * pulse * pulse;
}

/** Render-only cruise weight based on actual motion, not keys or animation time. */
export function forwardFlightWeight(travel: number, lift: number, dt: number) {
  if (![travel, lift, dt].every(Number.isFinite) || travel <= 0 || dt <= 0) return 0;
  const speed = Math.max(0, Math.min(1, (travel / dt - 0.15) / 1.35));
  return speed * speed * (3 - 2 * speed) * (travel / (travel + Math.abs(lift)));
}

/** Final approach blends ground targets before the first planted gait frame. */
export function landingContact(clearance: number) {
  if (!Number.isFinite(clearance)) return 0;
  const t = Math.max(0, Math.min(1, (0.45 - clearance) / 0.3));
  return t * t * (3 - 2 * t);
}

/** Bank responds to angular velocity, not the number of rendered frames. */
export function flightBankTarget(turn: number, dt: number) {
  if (!Number.isFinite(turn) || !Number.isFinite(dt) || dt <= 0) return 0;
  return Math.max(-0.4, Math.min(0.4, (-turn * 0.08) / dt));
}

/** Once airborne, altitude adjustments must not replay the takeoff pose. */
export function flightAnimationClip(current: string, height: number, targetHeight: number) {
  return current !== 'fly' && height < targetHeight - 0.35 ? 'takeoff' : 'fly';
}
