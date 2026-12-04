import type { Look } from '../character/look.ts';
import { characterRules } from '../character/rules.ts';
import { paintPose, poseOf } from '../character/draw.ts';
import { env } from './core.ts';

/** Short, cancellable transition, using the current customized pixel companion.
 * Fixed overlay lives outside the clipped profile frame. No persistent state.
 */
export function departWorld(
  source: HTMLCanvasElement | null,
  look: Look,
  enter: () => void,
  cancelled: () => void = () => {},
) {
  let bounds = source?.getBoundingClientRect();
  if (
    !source ||
    !bounds ||
    !bounds.width ||
    document.hidden ||
    env.reduced ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    typeof source.animate !== 'function'
  ) {
    enter();
    return () => {};
  }
  // On a narrow screen the entry button may be just below the portrait.
  if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) {
    source.scrollIntoView({ block: 'center', behavior: 'instant' });
    bounds = source.getBoundingClientRect();
  }
  const flyer = document.createElement('canvas');
  const scale = Math.max(1, Math.round(bounds.width / 48));
  flyer.width = 48 * scale;
  flyer.height = 48 * scale;
  flyer.className = 'world-departure-sprite';
  flyer.setAttribute('aria-hidden', 'true');
  Object.assign(flyer.style, {
    position: 'fixed',
    left: bounds.left + 'px',
    top: bounds.top + 'px',
    width: bounds.width + 'px',
    height: bounds.height + 'px',
    zIndex: '1000',
    pointerEvents: 'none',
    imageRendering: 'pixelated',
    transformOrigin: '50% 55%',
  });
  const ctx = flyer.getContext('2d');
  const pose = poseOf(look, { plain: true, smile: true });
  if (!ctx || !pose) {
    enter();
    return () => {};
  }
  // Start from the actual profile pixels. After takeoff use the shadow-free pose.
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0, flyer.width, flyer.height);
  document.body.append(flyer);
  const previousVisibility = source.style.visibility;
  source.style.visibility = 'hidden';
  const cx = bounds.left + bounds.width / 2;
  const cy = bounds.top + bounds.height / 2;
  const dx = Math.min(window.innerWidth * 0.65, window.innerWidth - cx + bounds.width * 0.35);
  const dy = -Math.max(cy + bounds.height * 0.6, 220);
  const animation = flyer.animate(
    [
      { transform: 'translate(0,0) scale(1)', offset: 0 },
      { transform: 'translate(0,9px) scale(1.08,.91)', offset: 0.14 },
      { transform: 'translate(12px,-26px) rotate(-9deg) scale(.96,1.07)', offset: 0.28 },
      {
        transform: `translate(${dx * 0.34}px,${dy * 0.32}px) rotate(14deg) scale(1.06,.89)`,
        offset: 0.46,
      },
      {
        transform: `translate(${dx * 0.62}px,${dy * 0.65}px) rotate(-7deg) scale(.91,1.04)`,
        offset: 0.67,
      },
      { transform: `translate(${dx}px,${dy}px) rotate(13deg) scale(.75)`, opacity: 0, offset: 1 },
    ],
    { duration: 760, easing: 'ease-in-out', fill: 'both' },
  );
  let active = true;
  let flap = 0;
  let flapping: number | undefined;
  const wing = characterRules.palette[look.paint.body[4] ?? 4] ?? '#ffcd75';
  const feather = characterRules.palette[look.paint.body[3] ?? 3] ?? '#ef7d57';
  function drawFlying() {
    ctx!.clearRect(0, 0, flyer.width, flyer.height);
    // Pixel wings are drawn behind the real customized body; no generic replacement sprite.
    const lift = [5, 0, -4, 0][flap % 4]!;
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i += 1) {
        const x = side < 0 ? 17 - i : 30 + i;
        const y = 27 - Math.round((lift * i) / 7);
        const h = 6 - Math.floor(i / 2);
        ctx!.fillStyle = feather;
        ctx!.fillRect(x * scale, y * scale, scale, h * scale);
        ctx!.fillStyle = wing;
        ctx!.fillRect(x * scale, y * scale, scale, Math.max(1, h - 2) * scale);
      }
    }
    paintPose(ctx!, pose!, 0, 0, scale);
    flap += 1;
  }
  const lift = window.setTimeout(() => {
    drawFlying();
    flapping = window.setInterval(drawFlying, 85);
  }, 120);
  function finish(navigate: boolean) {
    if (!active) return;
    active = false;
    window.clearTimeout(lift);
    window.clearInterval(flapping);
    window.clearTimeout(deadline);
    animation.cancel();
    flyer.remove();
    source!.style.visibility = previousVisibility;
    document.removeEventListener('visibilitychange', visibility);
    window.removeEventListener('hashchange', cancel);
    if (navigate) enter();
    else cancelled();
  }
  function visibility() {
    if (document.hidden) finish(true);
  }
  function cancel() {
    finish(false);
  }
  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('hashchange', cancel);
  const deadline = window.setTimeout(() => finish(true), 850);
  void animation.finished.then(() => finish(true), cancel);
  return cancel;
}
