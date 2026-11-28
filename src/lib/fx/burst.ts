/**
 * 누른 자리에 튀는 도트 조각(#25). 그리기는 효과 층의 공용 조각 밭(sparkle.ts 의 sparkle)이 한다.
 *
 * - 한 번 누르면 8개(큰 것 6px 둘·작은 것 3px 여섯). 260ms 안에 사라진다(누른 뒤 곧 화면이 쉬게 — 대화상자의
 *   '가만히 두면 루프가 쉰다' 300ms 기준 안). 한꺼번에 48개를 넘지 않는다.
 * - 대상: 누를 수 있는 것(core 의 PRESSABLE: 버튼·탭·칩·링크·스위치·호봉이 등)만. 글자 입력칸·[data-fx-off]·비활성은 빼고,
 *   본문 빈 곳·글 선택에서는 튀지 않는다.
 * - 마우스: pointerdown 순간 바로(손맛).
 * - 터치·펜: pointerdown 에서는 자리만 적어 두고, 10px 안에서 떼면(pointerup) 그때 튄다.
 *   스크롤이 시작되면 브라우저가 pointercancel 을 보내므로 튀지 않는다(화면을 넘길 때마다 튀지 않게).
 * - 움직임 줄이기·설정에서 끄면(settings.sparkles) 튀지 않는다.
 */
import { env, isTextEntry, PRESSABLE, startFx } from './core.ts';
import { sparkle } from './sparkle.ts';

/** 이보다 많이 움직이면 누름이 아니라 끌기·스크롤(px) */
export const SLOP = 10;
/** 조각의 수명(ms) */
export const BURST_TTL: readonly [number, number] = [200, 260];

let enabled = true;

/** 설정의 '누를 때 조각' 스위치(settings.sparkles) */
export function setBurstEnabled(on: boolean): void {
  enabled = on;
}

export function burstEnabled(): boolean {
  return enabled;
}

/** 누른 것이 조각을 받을 대상인지 */
export function burstTarget(target: Element | null): boolean {
  if (!target || isTextEntry(target)) return false;
  const hit = target.closest(PRESSABLE);
  return !!hit && !hit.matches(':disabled, [aria-disabled="true"]');
}

export function initBurst(): () => void {
  const ctl = new AbortController();
  startFx().addEventListener('abort', () => ctl.abort(), { once: true });
  const { signal } = ctl;
  let pending: { id: number; x: number; y: number } | null = null;

  const down = (e: PointerEvent) => {
    pending = null;
    if (!enabled || !e.isPrimary || e.button !== 0 || env.reduced) return;
    if (!burstTarget(e.target as Element | null)) return;
    if (e.pointerType === 'mouse') sparkle(e.clientX, e.clientY, { ttl: BURST_TTL });
    else pending = { id: e.pointerId, x: e.clientX, y: e.clientY };
  };
  const move = (e: PointerEvent) => {
    if (
      pending &&
      e.pointerId === pending.id &&
      Math.hypot(e.clientX - pending.x, e.clientY - pending.y) > SLOP
    )
      pending = null;
  };
  const up = (e: PointerEvent) => {
    if (!pending || e.pointerId !== pending.id) return;
    const p = pending;
    pending = null;
    if (enabled && Math.hypot(e.clientX - p.x, e.clientY - p.y) <= SLOP)
      sparkle(e.clientX, e.clientY, { ttl: BURST_TTL });
  };
  const cancel = () => {
    pending = null;
  };

  const passive = { passive: true, signal };
  document.addEventListener('pointerdown', down, passive);
  document.addEventListener('pointermove', move, passive);
  document.addEventListener('pointerup', up, passive);
  document.addEventListener('pointercancel', cancel, passive);
  // 스크롤이 시작되면(관성 포함) 누름이 아니다
  window.addEventListener('scroll', cancel, { passive: true, capture: true, signal });
  return () => {
    ctl.abort();
    pending = null;
  };
}
