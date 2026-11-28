/**
 * 버튼 올림·누름 손맛(#25). 모양은 CSS(app.css 의 "버튼" 절)가 하고, 여기서는 CSS 만으로 안 되는 것을 한다.
 *
 * 1. 키보드로 누를 때도 눌린 모습: Enter·Space 를 누르는 동안 data-fx-down 을 붙인다
 *    (Chrome 은 Space 에만 :active 를 주고 Enter 에는 주지 않는다).
 * 2. 뗄 때 한 번 튕김: 손을 떼면 .fx-pop 을 붙여 1px 위로 60ms 튀었다가 제자리에 온다.
 *    튕김은 `translate` 속성으로 하므로 올림(hover)의 transform 위에 더해진다:
 *    마우스를 올린 채 떼면 -1(올림) → -2 → -1, 터치·키보드면 0 → -1 → 0. 값은 언제나 정수 px.
 *    클래스는 animationend 에서 뗀다(애니메이션이 꺼져 있으면 200ms 뒤 예비 타이머가 뗀다).
 *
 * 3. 누름 신호: 누를 수 있는 것을 누르면 'press', 스위치(체크 칸)를 바꾸면 'toggle'(detail.on) 신호를 낸다.
 *    효과음은 이 신호를 듣는다(cues.ts). 자기 신호를 따로 내는 것(알 콕·호봉이 쓰다듬기)은 [data-fx-quiet] 로 뺀다.
 *    키보드·낭독기 누름도 click 이므로 같이 잡힌다.
 *
 * 움직임 줄이기면 2는 하지 않는다(1은 색 변화만 남는다: app.css 가 transform 을 끈다).
 */
import { env, PRESSABLE, startFx } from './core.ts';
import { emitCue } from './cues.ts';

export const PRESS_TARGETS = '.btn';

function popOut(el: HTMLElement): void {
  if (env.reduced || !el.isConnected) return;
  el.classList.remove('fx-pop');
  void el.offsetWidth;
  el.classList.add('fx-pop');
  const done = () => {
    el.classList.remove('fx-pop');
    el.removeEventListener('animationend', onEnd);
    window.clearTimeout(spare);
  };
  const onEnd = (e: AnimationEvent) => {
    if (e.target === el && e.animationName === 'fx-pop') done();
  };
  el.addEventListener('animationend', onEnd);
  const spare = window.setTimeout(done, 200);
}

export function initPress(): () => void {
  const ctl = new AbortController();
  startFx().addEventListener('abort', () => ctl.abort(), { once: true });
  const { signal } = ctl;
  let downEl: HTMLElement | null = null;
  let enterTimer = 0;

  const keydown = (e: KeyboardEvent) => {
    if (e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return;
    const el = (e.target as Element | null)?.closest<HTMLElement>(PRESS_TARGETS);
    if (!el || el.matches(':disabled')) return;
    el.setAttribute('data-fx-down', '');
    downEl = el;
    // Enter 는 누르는 순간 실행되므로 짧게 보여 주고 뗀다
    if (e.key === 'Enter') {
      window.clearTimeout(enterTimer);
      enterTimer = window.setTimeout(() => {
        el.removeAttribute('data-fx-down');
        popOut(el);
      }, 90);
    }
  };
  const keyup = () => {
    if (!downEl) return;
    const el = downEl;
    downEl = null;
    if (el.hasAttribute('data-fx-down')) {
      el.removeAttribute('data-fx-down');
      popOut(el);
    }
  };
  const blur = () => {
    downEl?.removeAttribute('data-fx-down');
    downEl = null;
  };
  const pointerup = (e: PointerEvent) => {
    const el = (e.target as Element | null)?.closest<HTMLElement>(PRESS_TARGETS);
    if (el && !el.matches(':disabled')) popOut(el);
  };

  const click = (e: MouseEvent) => {
    const t = e.target as Element | null;
    if (!t || t.closest('[data-fx-quiet]')) return;
    const hit = t.closest<HTMLElement>(PRESSABLE);
    if (!hit || hit.matches(':disabled, [aria-disabled="true"]')) return;
    // 체크 칸·라디오는 change 에서 한 번만(라벨을 누르면 click 이 두 번 온다)
    if (hit instanceof HTMLLabelElement || hit instanceof HTMLInputElement) return;
    emitCue('press', { tab: hit.classList.contains('tab') });
  };
  const change = (e: Event) => {
    const t = e.target;
    if (!(t instanceof HTMLInputElement) || t.closest('[data-fx-quiet]')) return;
    if (t.type === 'checkbox') emitCue('toggle', { on: t.checked });
    else if (t.type === 'radio') emitCue('press', { tab: false });
  };

  document.addEventListener('click', click, { passive: true, signal });
  document.addEventListener('change', change, { passive: true, signal });
  document.addEventListener('keydown', keydown, { capture: true, signal });
  document.addEventListener('keyup', keyup, { capture: true, signal });
  document.addEventListener('focusout', blur, { capture: true, signal });
  document.addEventListener('pointerup', pointerup, { passive: true, signal });
  return () => {
    ctl.abort();
    window.clearTimeout(enterTimer);
    blur();
  };
}
