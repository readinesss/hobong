/**
 * 메뉴 ▶ 커서(#25). 마우스를 올린 것과 키보드 포커스(:focus-visible)가 같은 커서 하나를 쓴다.
 *
 * - 대상: 하단 탭·옆 레일(.tab), 버튼(.btn), 칩(.chip), 접기(summary), [data-fx-cursor]
 * - 탭은 칸 안쪽 왼쪽에, 나머지는 버튼 테두리 바깥 왼쪽(1px 띄움)에 놓는다. 왼쪽에 자리가 없으면 오른쪽에 ◀ 로.
 * - 2px 도트(아이콘과 같은 단위) 4×7칸 = 8×14px. 색은 포커스 링 색(--focus), 남색 제목 줄 안에서는 금색.
 * - 새 대상에 올 때 1초 박자로 3번 옅어졌다가(완전히 꺼지지 않는다) 그 뒤로는 켜진 채 멈춘다(WCAG 2.2.2, 사무실 수위).
 *   움직임 줄이기면 깜빡이지 않는다.
 * - 화면이 바뀌어 대상이 DOM 에서 빠지면 숨는다(누름·hashchange 뒤 잠깐 자리를 다시 본다. 앱은 go() 에서 refreshCursor()).
 * - 터치: 마우스 올림이 없으므로 키보드 포커스일 때만 나온다.
 * - 효과 층 안의 aria-hidden 요소라 낭독기·포커스 순서에 영향이 없다.
 * - 설정 '도트 커서'(settings.pointer = 'system')로 끄면 나오지 않는다(setCursorEnabled).
 */
import { fxLayer, startFx, wake } from './core.ts';

export const CURSOR_TARGETS = '.tab, .btn, .chip, summary, [data-fx-cursor]';

const SVG_RIGHT =
  '<svg viewBox="0 0 4 7" width="8" height="14" shape-rendering="crispEdges"><path d="M0 0h1v7h-1zM1 1h1v5h-1zM2 2h1v3h-1zM3 3h1v1h-1z"/></svg>';

let el: HTMLDivElement | null = null;
let hoverTarget: HTMLElement | null = null;
let focusTarget: HTMLElement | null = null;
let shown: HTMLElement | null = null;
let lastKey = '';
let enabled = true;

/** 설정의 '도트 커서' 스위치. 끄면 바로 숨는다 */
export function setCursorEnabled(on: boolean): void {
  enabled = on;
  if (el) nudge();
}

function target(): HTMLElement | null {
  if (!enabled) return null;
  // 마지막으로 움직인 쪽이 이긴다: 마우스가 무엇 위에 있으면 그것, 아니면 키보드 포커스
  const t = hoverTarget ?? focusTarget;
  if (!t || !t.isConnected) return null;
  if (t.matches(':disabled, [aria-disabled="true"]')) return null;
  return t;
}

function place(): boolean {
  if (!el) return false;
  const t = target();
  if (!t) {
    if (shown) {
      el.hidden = true;
      shown = null;
      lastKey = '';
    }
    return false;
  }
  const r = t.getBoundingClientRect();
  if (r.width === 0 || r.bottom < 0 || r.top > innerHeight) {
    el.hidden = true;
    return true;
  }
  const inside = t.classList.contains('tab');
  let x: number;
  let flip = false;
  if (inside) x = r.left + 3;
  else {
    // 버튼 테두리(3px) 밖 틈의 가운데. 왼쪽에 자리가 없으면 오른쪽에 뒤집어서
    x = r.left - 12;
    if (x < 2) {
      x = r.right + 3;
      flip = true;
    }
  }
  const y = r.top + r.height / 2 - 7;
  const key = `${Math.round(x)},${Math.round(y)},${flip}`;
  if (key !== lastKey) {
    el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
    el.classList.toggle('flip', flip);
    el.classList.toggle('on-title', !!t.closest('.win-title, .top'));
    lastKey = key;
  }
  if (shown !== t) {
    el.hidden = false;
    // 새 대상으로 옮길 때마다 깜빡임을 처음부터(켜진 상태로) 시작
    el.classList.remove('enter');
    void el.offsetWidth;
    el.classList.add('enter');
    shown = t;
  }
  return true;
}

/** 대상이 바뀌거나 스크롤·크기가 바뀐 뒤 잠깐(250ms)만 매 프레임 자리를 맞추고 멈춘다 */
let until = 0;
const job = (now: number) => place() && now < until;
export function refreshCursor(): void {
  nudge();
}
function nudge(): void {
  until = performance.now() + 250;
  wake(job);
}

export function initCursor(): () => void {
  const layer = fxLayer();
  const ctl = new AbortController();
  // core 가 거둬질 때(disposeFx)도 함께 풀린다
  startFx().addEventListener('abort', () => ctl.abort(), { once: true });
  const { signal } = ctl;
  el = document.createElement('div');
  el.className = 'fx-cursor';
  el.hidden = true;
  el.innerHTML = SVG_RIGHT;
  layer.append(el);

  const over = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const t = (e.target as Element | null)?.closest<HTMLElement>(CURSOR_TARGETS) ?? null;
    if (t !== hoverTarget) {
      hoverTarget = t;
      if (shown || target()) nudge();
    }
  };
  const leaveWindow = (e: PointerEvent) => {
    if (e.relatedTarget === null) {
      hoverTarget = null;
      nudge();
    }
  };
  const focusIn = (e: FocusEvent) => {
    const t = e.target as HTMLElement;
    focusTarget = t.matches(':focus-visible') ? t.closest<HTMLElement>(CURSOR_TARGETS) : null;
    // 키보드로 옮기면 마우스가 올려져 있던 것보다 포커스를 보인다
    if (focusTarget) hoverTarget = null;
    nudge();
  };
  const focusOut = () => {
    focusTarget = null;
    if (shown) nudge();
  };
  const down = (e: PointerEvent) => {
    // 터치로 누르면 키보드 포커스 커서를 치운다(터치 기기에서는 누를 때 반응만)
    if (e.pointerType !== 'mouse') {
      focusTarget = null;
      hoverTarget = null;
    }
    // 보이는 ▶ 가 없고 가리킬 것도 없으면 루프를 깨우지 않는다(누르기만 해서 프레임이 돌지 않게)
    if (shown || target()) nudge();
  };
  const follow = () => {
    if (shown) nudge();
  };

  const passive = { passive: true, signal };
  document.addEventListener('pointerover', over, passive);
  document.addEventListener('pointerout', leaveWindow, passive);
  document.addEventListener('pointerdown', down, passive);
  // 누른 뒤 화면이 바뀌면(탭·링크) 올려 둔 대상이 DOM 에서 빠진다: 클릭·hashchange 뒤 250ms 자리를 다시 본다
  document.addEventListener('click', follow, passive);
  window.addEventListener('hashchange', follow, passive);
  document.addEventListener('focusin', focusIn, { signal });
  document.addEventListener('focusout', focusOut, { signal });
  window.addEventListener('resize', follow, passive);
  window.addEventListener('scroll', follow, { passive: true, capture: true, signal });
  return () => {
    ctl.abort();
    hoverTarget = focusTarget = shown = null;
    lastKey = '';
    until = 0;
    el?.remove();
    el = null;
  };
}

/** 테스트·probe 용: ▶ 가 보이는지와 가리키는 것 */
export function cursorState(): { shown: boolean; target: string | null } {
  return {
    shown: !!shown && !!el && !el.hidden,
    target: shown?.textContent?.trim().slice(0, 20) ?? null,
  };
}
