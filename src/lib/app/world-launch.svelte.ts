/**
 * 호봉월드 창 열기 요청(docs/world BACKLOG W0-01).
 *
 * 월드 창(`WorldDialog`)은 `App.svelte` 최상위 한 곳에서만 그린다. 홈 상태창·생활 창처럼 월드를
 * 여는 곳은 여기에 '열어 달라'는 요청만 남긴다. 창을 연 화면 안(상태창 region, 다른 대화상자 안)에
 * 그리면 전체 화면 월드가 조상의 배치·효과를 따라가고, 같은 창이 여러 벌 생긴다.
 *
 * 닫으면 `Modal` 이 열 때 포커스가 있던 곳(연 단추)으로 포커스를 돌려준다.
 */
import type { Look } from '../character/look.ts';

export interface WorldRequest {
  /** 월드에 데려갈 호봉이의 모습. 연 순간의 모습을 쓴다 */
  look: Look;
  /** 홈에서 호봉이가 날아가는 연출 뒤에 열었는지(월드 쪽 착지 연출) */
  arrival: boolean;
}

class WorldLaunch {
  /** 열려 있는 월드 창. null 이면 닫혀 있다. 모습 객체를 깊게 감싸지 않도록 raw 로 둔다 */
  request = $state.raw<WorldRequest | null>(null);

  show(look: Look, arrival = false): void {
    this.request = { look, arrival };
  }

  close(): void {
    this.request = null;
  }
}

export const worldLaunch = new WorldLaunch();
