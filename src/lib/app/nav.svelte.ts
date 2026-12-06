/** 화면 전환과 시작 화면을 분리한다. 주소의 직접 링크는 한 번 열 수 있지만
 * 내부 탭 이동의 주소가 다음 실행의 시작 설정을 덮어쓰지 않는다. */

export const TABS = [
  { id: 'home', label: '홈', icon: 'icon-home' },
  { id: 'leave', label: '연가', icon: 'icon-palm' },
  { id: 'badges', label: '업적', icon: 'icon-medal' },
  { id: 'card', label: '카드', icon: 'icon-camera' },
  { id: 'settings', label: '설정', icon: 'icon-gear' },
  { id: 'world', label: '호봉월드', icon: 'icon-heart' },
] as const;

export type TabId = (typeof TABS)[number]['id'];

export function fromHash(hash: string, fallback: TabId = 'home'): TabId {
  const id = hash.replace(/^#\/?/, '');
  return TABS.some((t) => t.id === id) ? (id as TabId) : fallback;
}

class Nav {
  tab = $state<TabId>('home');
  /** 설정 화면을 열면서 '내 정보 고치기' 대화상자도 바로 열어 달라는 요청(안내 띠의 버튼) */
  editProfileRequested = $state(false);
  /** 연가 화면을 열면서 '부여 일수' 대화상자도 바로 열어 달라는 요청(홈 연가 창의 [부여 일수 넣기]) */
  editGrantRequested = $state(false);
  /** 연가 화면을 열면서 '연가 정리' 대화상자도 바로 열어 달라는 요청(홈 연가 창의 [연말 정리 해 보기], #33) */
  yearEndRequested = $state(false);
  /** 설정 화면을 열면서 '호봉이 꾸미기' 고르는 창도 바로 열어 달라는 요청(홈 안내 창의 [호봉이 꾸미기]) */
  lookRequested = $state(false);

  start(preferred: TabId = 'home', ready = true): void {
    const hash = location.hash;
    const internal = history.state?.hobongTab === hash;
    const explicit = history.state?.hobongIncoming === hash;
    const restored = performance.getEntriesByType('navigation').some((entry) => {
      const type = (entry as PerformanceNavigationTiming).type;
      return type === 'reload' || type === 'back_forward';
    });
    const route = TABS.some((t) => hash === '#' + t.id || hash === '#/' + t.id);
    // Older versions wrote unmarked hashes; a restored/reloaded legacy tab
    // must also respect the configured startup screen.
    this.tab = internal || (ready && restored && !explicit) ? preferred : fromHash(hash, preferred);
    if (ready && route) this.clearRoute();
    else if (!ready && route && !internal) {
      try {
        history.replaceState({ ...history.state, hobongIncoming: hash }, '');
      } catch {
        // Direct links remain available when history state is restricted.
      }
    }
    window.addEventListener('hashchange', () => {
      this.tab = fromHash(location.hash, preferred);
      this.rememberRoute();
    });
  }

  private clearRoute(): void {
    try {
      history.replaceState(
        { ...history.state, hobongTab: null, hobongIncoming: null },
        '',
        location.href.split('#')[0],
      );
    } catch {
      // file:// 등에서 막히면 내부 화면은 그대로 사용할 수 있다.
      this.rememberRoute();
    }
  }

  private rememberRoute(): void {
    try {
      history.replaceState({ ...history.state, hobongTab: location.hash }, '');
    } catch {
      // 주소 변경 제한과 화면 상태는 별개다.
    }
  }

  go(tab: TabId): void {
    this.tab = tab;
    const hash = `#${tab}`;
    try {
      history.replaceState({ ...history.state, hobongTab: hash, hobongIncoming: null }, '', hash);
    } catch {
      this.rememberRoute();
    }
    window.scrollTo({ top: 0 });
  }
}

export const nav = new Nav();
