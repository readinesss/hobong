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

  start(preferred: () => TabId, ready: () => boolean): void {
    const hash = location.hash;
    const state = history.state;
    const internal = state?.hobongTab === hash;
    const incoming = state?.hobongIncoming === hash;
    const route = TABS.find((t) => hash === '#' + t.id || hash === '#/' + t.id)?.id;
    // The per-tab marker is a fallback for file:// and engines without navigation timing.
    // It stores no personnel data, is never exported, and survives only this tab's session.
    let seen = false;
    try {
      seen = sessionStorage.getItem('hobong.nav.started') === location.pathname;
      sessionStorage.setItem('hobong.nav.started', location.pathname);
    } catch {
      // Startup must also work when storage is restricted.
    }
    const restored =
      performance.getEntriesByType('navigation').some((entry) => {
        const type = (entry as PerformanceNavigationTiming).type;
        return type === 'reload' || type === 'back_forward';
      }) ||
      performance.navigation?.type === 1 ||
      performance.navigation?.type === 2 ||
      (seen && state === null && !hash.startsWith('#/'));
    // Reloading an active world keeps its scene entry, as before. A new root
    // visit or any other internal tab starts at the configured screen.
    if (route === 'world' && internal) this.tab = 'world';
    // Legacy #tab addresses were written by ordinary navigation. On a cold
    // start they cannot distinguish a restored bookmark from a direct link.
    // Only #/tab is an explicit entry link; in-app hashchange still works.
    else if (internal || (ready() && (!hash.startsWith('#/') || (restored && !incoming))))
      this.tab = preferred();
    else this.tab = route ?? preferred();
    if (route) this.rememberRoute(ready(), '#' + this.tab);
    window.addEventListener('hashchange', () => {
      this.tab = fromHash(location.hash, preferred());
      if (location.hash) this.rememberRoute(ready(), location.hash);
    });
  }

  private rememberRoute(ready: boolean, hash: string): void {
    try {
      history.replaceState(
        { ...history.state, hobongTab: ready ? hash : null, hobongIncoming: ready ? null : hash },
        '',
        hash,
      );
    } catch {
      // Restricted history must not prevent use of the app.
    }
  }

  go(tab: TabId): void {
    this.tab = tab;
    const hash = `#${tab}`;
    this.rememberRoute(true, hash);
    window.scrollTo({ top: 0 });
  }
}

export const nav = new Nav();
