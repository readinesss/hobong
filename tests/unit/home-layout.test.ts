import { describe, expect, it } from 'vitest';
import {
  DEFAULT_HOME_ORDER,
  loadHomeOrder,
  swapHomePanels,
} from '../../src/lib/app/home-layout.ts';

describe('홈 패널 배치', () => {
  it('두 패널을 바꾸고 저장한 순서가 그대로 돌아온다', () => {
    const order = swapHomePanels(DEFAULT_HOME_ORDER, 0, 6);
    expect(order[0]).toBe('leave');
    expect(order[6]).toBe('status');
    expect(DEFAULT_HOME_ORDER[0]).toBe('status');
    expect(loadHomeOrder(JSON.stringify(order))).toEqual(order);
  });

  it('잘못된 저장값과 위치는 안전하게 처리한다', () => {
    for (const raw of [null, '{', '[]', JSON.stringify(Array(8).fill('status'))])
      expect(loadHomeOrder(raw)).toEqual(DEFAULT_HOME_ORDER);
    expect(swapHomePanels(DEFAULT_HOME_ORDER, 0, 999)).toEqual(DEFAULT_HOME_ORDER);
  });
});
