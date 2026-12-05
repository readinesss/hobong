/**
 * 앱 → 같은 출처의 호봉월드: 외형 DTO 를 `hobong.appearance.v1` 키에 쓴다(W0-05, WD-003).
 *
 * App.svelte 가 모습이 바뀔 때마다 부른다. 값이 같으면 쓰지 않는다. 프로필이 없으면(첫 화면·모두 지운 뒤) 지운다.
 * 저장소를 쓸 수 없는 상태(읽기 전용·막힘)에서는 부르지 않는다. 실패해도 앱 동작에는 지장이 없다.
 */
import { APPEARANCE_KEY } from './contract.ts';

export function syncAppearance(text: string | null): void {
  try {
    const store = globalThis.localStorage;
    if (!store) return;
    const before = store.getItem(APPEARANCE_KEY);
    if (text === null) {
      if (before !== null) store.removeItem(APPEARANCE_KEY);
    } else if (before !== text) store.setItem(APPEARANCE_KEY, text);
  } catch {
    // 저장소가 막혀 있으면 월드는 기본 호봉이로 시작한다
  }
}
