import { describe, expect, it } from 'vitest';
import { addScore, readScores } from '../../src/lib/game/records.ts';
import {
  memoryDeck,
  memoryPoints,
  SORT_TASKS,
  shuffle,
} from '../../src/lib/game/companion-games.ts';

describe('개인 미니게임 기록', () => {
  it('잘못된 기록 제외, 게임별 상위 5개, 기존 기록 유지', () => {
    const before = readScores('{"catch":[5,10,-1,"20",null],"memory":[100]}');
    expect(before.catch).toEqual([10, 5]);
    let next = before;
    for (let i = 0; i < 7; i++) next = addScore(next, 'sorting', i * 100);
    expect(next.sorting).toEqual([600, 500, 400, 300, 200]);
    expect(next.catch).toEqual([10, 5]);
    expect(next.memory).toEqual([100]);
  });
  it('짝 덱은 동일 시드 재현, 각 그림 2장이고 적은 시도가 유리하다', () => {
    const deck = memoryDeck(42);
    expect(deck).toEqual(memoryDeck(42));
    expect(deck).toHaveLength(12);
    for (const item of new Set(deck)) expect(deck.filter((x) => x === item)).toHaveLength(2);
    expect(memoryPoints(6)).toBeGreaterThan(memoryPoints(9));
    expect(shuffle(SORT_TASKS, 7)).toHaveLength(9);
  });
});
