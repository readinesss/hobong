/**
 * 도트풍 툴팁(#25). 마우스를 올리거나(0.45초 뒤) 키보드 포커스가 가면(0.15초 뒤) 대상 아래(자리가 없으면 위)에 뜬다.
 *
 * 글: data-tip > title > (글자 없는 아이콘 버튼의) aria-label 순.
 * - 툴팁은 효과 층의 다른 것들처럼 pointer-events:none 이다. 툴팁 아래 칸(촘촘한 달력·세로 버튼 줄)도
 *   그대로 눌리고, 그 칸에 올리면 그 칸의 툴팁으로 바로 바뀐다.
 * - WCAG 1.4.13
 *   · 닫기: Esc 로 닫힌다. Esc 는 가로채지 않고 그대로 흘려보낸다(대화상자 안이면 툴팁과 대화상자가 한 번에 닫힌다).
 *   · 머물기: 마우스를 대상에서 툴팁 쪽으로 옮기는 동안(대상·틈·툴팁 사각형 안) 닫히지 않는다.
 *     pointer-events 대신 포인터 좌표로 판단한다. 다른 대상 위에 오면 그쪽이 이긴다.
 *   · 지속: 대상에서 떠나거나 포커스가 빠질 때까지 머문다.
 * - 브라우저 기본 툴팁(title)과 겹치지 않게: 마우스로 띄운 동안만 title 을 data-fx-title 로 옮겼다가 닫을 때 되돌린다.
 *   그 사이 이름이 title 뿐인 요소는 같은 글을 aria-label 로 잠시 줘 접근 가능한 이름이 비지 않게 한다.
 *   키보드 포커스로 띄운 툴팁은 title 을 건드리지 않는다(낭독기가 포커스 직후 이름·설명을 읽으므로).
 *   (앱에 붙일 때는 title 대신 data-tip + aria-label/aria-describedby 를 써서 이 옮기기 자체를 없앤다)
 * - 툴팁 자체는 aria-hidden 이다(낭독기는 원래 이름·설명을 읽는다. 두 번 읽지 않게).
 * - 터치: 띄우지 않는다(누를 때 반응만). 키보드 포커스로는 뜬다.
 * - 움직임 줄이기: 나타날 때 2단 도트 등장(투명도·2px 내려오기)을 하지 않는다.
 */
import { env, fxLayer, startFx } from './core.ts';

export const TIP_TARGETS =
  '[data-tip], [title], [data-fx-title], button[aria-label], a[aria-label], [role="button"][aria-label]';

const GAP = 9;

let tip: HTMLDivElement | null = null;
let current: HTMLElement | null = null;
let showTimer = 0;
let hideTimer = 0;
let byKeyboard = false;

function textFor(el: HTMLElement): string {
  const own =
    el.getAttribute('data-tip') ?? el.getAttribute('data-fx-title') ?? el.getAttribute('title');
  if (own) return own;
  const label = el.getAttribute('aria-label');
  // 글자가 보이는 버튼은 툴팁이 필요 없다(같은 말을 두 번 보여 주지 않는다)
  if (label && (el.innerText ?? '').trim() === '') return label;
  return '';
}

function position(el: HTMLElement): void {
  if (!tip) return;
  const r = el.getBoundingClientRect();
  const tw = tip.offsetWidth;
  const th = tip.offsetHeight;
  let x = Math.round(r.left + r.width / 2 - tw / 2);
  x = Math.max(6, Math.min(innerWidth - tw - 6, x));
  let y = Math.round(r.bottom + GAP);
  let above = false;
  if (y + th > innerHeight - 6) {
    y = Math.round(r.top - th - GAP);
    above = true;
  }
  tip.style.transform = `translate(${x}px, ${y}px)`;
  tip.classList.toggle('above', above);
  // 꼬리 위치(대상 가운데)
  tip.style.setProperty('--tail', `${Math.round(r.left + r.width / 2 - x - 3)}px`);
}

/** 마우스가 "대상 → 틈 → 툴팁" 안에 있는지(툴팁으로 옮겨 가는 동안 닫지 않는다) */
function inHoverZone(x: number, y: number): boolean {
  if (!tip || !current || tip.hidden) return false;
  const a = current.getBoundingClientRect();
  const b = tip.getBoundingClientRect();
  const inRect = (r: DOMRect, m = 0) =>
    x >= r.left - m && x <= r.right + m && y >= r.top - m && y <= r.bottom + m;
  if (inRect(a) || inRect(b, 2)) return true;
  // 대상과 툴팁 사이 틈(꼬리가 있는 띠). 가로는 둘 중 좁은 쪽 폭
  const left = Math.max(a.left, b.left);
  const right = Math.min(a.right, b.right);
  const top = Math.min(a.bottom, b.bottom);
  const bottom = Math.max(a.top, b.top);
  return x >= left && x <= right && y >= Math.min(top, bottom) && y <= Math.max(top, bottom);
}

function show(el: HTMLElement): void {
  if (!tip) return;
  const text = textFor(el);
  if (!text) return;
  if (current && current !== el) restoreTitle(current);
  current = el;
  if (!byKeyboard && el.hasAttribute('title')) {
    el.setAttribute('data-fx-title', el.getAttribute('title') ?? '');
    el.removeAttribute('title');
    // 이름이 title 뿐이면 같은 글을 잠시 aria-label 로(닫을 때 되돌린다)
    if (
      !el.hasAttribute('aria-label') &&
      !el.hasAttribute('aria-labelledby') &&
      (el.textContent ?? '').trim() === ''
    ) {
      el.setAttribute('aria-label', text);
      el.setAttribute('data-fx-label', '');
    }
  }
  tip.textContent = text;
  tip.hidden = false;
  position(el);
  tip.classList.remove('enter');
  if (!env.reduced) {
    void tip.offsetWidth;
    tip.classList.add('enter');
  }
}

function restoreTitle(el: HTMLElement): void {
  const saved = el.getAttribute('data-fx-title');
  if (saved !== null) {
    el.setAttribute('title', saved);
    el.removeAttribute('data-fx-title');
  }
  if (el.hasAttribute('data-fx-label')) {
    el.removeAttribute('aria-label');
    el.removeAttribute('data-fx-label');
  }
}

function hide(): void {
  window.clearTimeout(showTimer);
  window.clearTimeout(hideTimer);
  if (current) restoreTitle(current);
  current = null;
  if (tip) tip.hidden = true;
}

export function initTooltip(): () => void {
  const ctl = new AbortController();
  startFx().addEventListener('abort', () => ctl.abort(), { once: true });
  const { signal } = ctl;
  tip = document.createElement('div');
  tip.className = 'fx-tip';
  tip.hidden = true;
  fxLayer().append(tip);

  const schedule = (el: HTMLElement, delay: number) => {
    window.clearTimeout(showTimer);
    window.clearTimeout(hideTimer);
    if (current === el) return;
    // 이미 하나가 떠 있으면(옆 칸으로 옮겨 가는 중) 바로 바꾼다
    showTimer = window.setTimeout(() => show(el), current ? 0 : delay);
  };
  const leaveSoon = () => {
    window.clearTimeout(showTimer);
    if (hideTimer) return;
    hideTimer = window.setTimeout(() => {
      hideTimer = 0;
      // 그 사이 툴팁 쪽으로 옮겨 와 있으면 머문다
      if (!inHoverZone(env.x, env.y)) hide();
    }, 120);
  };
  const stay = () => {
    window.clearTimeout(hideTimer);
    hideTimer = 0;
  };

  const over = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const target = e.target as Element | null;
    const el = target?.closest<HTMLElement>(TIP_TARGETS) ?? null;
    if (el && textFor(el)) {
      if (el === current) return stay();
      byKeyboard = false;
      schedule(el, 450);
    } else if (current && !byKeyboard) {
      if (inHoverZone(e.clientX, e.clientY)) stay();
      else leaveSoon();
    } else window.clearTimeout(showTimer);
  };
  // 툴팁 위·틈에서 움직이는 동안: 밖으로 나가면 닫는다(pointerover 는 같은 요소 안에서는 다시 오지 않는다)
  const move = (e: PointerEvent) => {
    if (!current || byKeyboard || e.pointerType !== 'mouse') return;
    if (current.contains(e.target as Node)) return;
    if (inHoverZone(e.clientX, e.clientY)) stay();
    else if (!(e.target as Element | null)?.closest(TIP_TARGETS)) leaveSoon();
  };
  const leaveWindow = (e: PointerEvent) => {
    if (e.relatedTarget === null && !byKeyboard) hide();
  };
  const focusIn = (e: FocusEvent) => {
    const el = e.target as HTMLElement;
    if (!el.matches(':focus-visible')) return;
    const t = el.closest<HTMLElement>(TIP_TARGETS);
    if (t && textFor(t)) {
      if (current) hide();
      byKeyboard = true;
      schedule(t, 150);
    } else if (current) hide();
  };
  const focusOut = () => {
    if (byKeyboard) hide();
  };
  // Esc: 툴팁만 닫고 이벤트는 그대로 흘려보낸다(대화상자 닫기를 막지 않는다)
  const key = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && current) hide();
  };
  const down = () => hide();
  // 스크롤: 마우스 툴팁은 닫고, 키보드 툴팁은 따라간다(포커스를 옮기면 브라우저가 스크롤하므로 닫으면 안 뜬다)
  const scroll = () => {
    if (!byKeyboard) hide();
    else if (current) position(current);
  };

  const passive = { passive: true, signal };
  document.addEventListener('pointerover', over, passive);
  document.addEventListener('pointermove', move, passive);
  document.addEventListener('pointerout', leaveWindow, passive);
  document.addEventListener('focusin', focusIn, { signal });
  document.addEventListener('focusout', focusOut, { signal });
  window.addEventListener('keydown', key, { capture: true, signal });
  document.addEventListener('pointerdown', down, passive);
  window.addEventListener('scroll', scroll, { passive: true, capture: true, signal });
  return () => {
    hide();
    ctl.abort();
    tip?.remove();
    tip = null;
  };
}

/** 테스트·probe 용 */
export function tipState(): { shown: boolean; text: string; byKeyboard: boolean } {
  return { shown: !!tip && !tip.hidden, text: tip?.textContent ?? '', byKeyboard };
}
