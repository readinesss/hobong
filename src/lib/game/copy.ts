/**
 * 미니게임 '호봉이 결재 받기'(#55)의 글. 해요체, 호봉이 한마디(data/lines.json)와 같은 말투.
 * 점수는 '점', 별은 '승급 별'이다. 돈(원)·봉급·연가와 잇는 말은 쓰지 않는다(단위 테스트가 막는다).
 */
import type { EndReason, ItemKind } from './catch.ts';

export const GAME_TITLE = '호봉이 결재 받기';

export const GAME_HOWTO = [
  '떨어지는 결재 서류와 도장을 받아요. 노란 승급 별은 큰 점수예요.',
  '까만 야근 구름은 피해요. 세 번 부딪히면 끝나요.',
  '도장을 받으면 [쾅]이 차요. 누르면 구름을 한 번에 걷어 내요.',
  '점선 안에 서류가 겹치면 받아요. 10개 연속 받으면 하트 하나가 돌아와요.',
] as const;

export const GAME_KEYS = '←/→ 또는 A/D 이동 · Space 도장 쾅 · Esc 멈춤 · Enter 시작';

export const ITEM_NAMES: Readonly<Record<ItemKind, string>> = {
  paper: '결재 서류',
  stamp: '도장',
  star: '승급 별',
  cloud: '야근 구름',
};

export const SAY = {
  start: '시작! 45초 동안 결재 서류를 받아 주세요. 야근 구름은 피해요.',
  hit: (hearts: number) =>
    hearts > 0 ? `야근 구름에 부딪혔어요. 하트가 ${hearts}개 남았어요.` : '야근 구름에 부딪혔어요.',
  rush: '10초 남았어요. 막판이라 별이 잦아져요!',
  blast: (n: number) =>
    n > 0 ? `도장 쾅! 야근 구름 ${n}개를 걷어 냈어요.` : '도장 쾅! 걷어 낼 구름이 없었어요.',
  paused: (score: number) => `잠깐 멈췄어요. 지금 ${score}점이에요.`,
  resumed: '다시 시작해요.',
} as const;

export interface EndSummary {
  score: number;
  stars: number;
  bestCombo: number;
  bonus: number;
  reason: EndReason;
  /** 이번 판으로 최고 기록을 새로 세웠는지 */
  newBest: boolean;
}

/** 끝 화면의 호봉이 한마디(점수 구간 → 해요체 한 줄). 같은 결과면 늘 같은 말 */
export function endLine(s: Pick<EndSummary, 'score' | 'reason' | 'newBest' | 'stars'>): string {
  // 첫 판은 늘 새 기록이라, 점수가 넉넉할 때만 기록 이야기를 한다
  if (s.newBest && s.score >= 300) return '새 기록이에요! 오늘 결재함은 호봉이가 다 비웠어요.';
  if (s.reason === 'hearts') {
    if (s.score >= 300) return '야근 구름이 끈질겼어요. 그래도 서류는 많이 챙겼어요!';
    return '야근 구름이 많았네요. 물 한 잔 마시고 다시 해요.';
  }
  if (s.score >= 900) return '결재가 술술 풀렸어요. 칼퇴각이에요!';
  if (s.score >= 600) return '손이 척척 맞았어요. 오늘 일 잘 풀리겠어요.';
  if (s.score >= 300) return '차근차근 받았어요. 천천히, 꾸준히가 호봉이 방식이에요.';
  if (s.stars > 0) return '별도 하나 챙겼네요. 다음 판엔 더 받아 봐요.';
  return '몸 풀기 끝! 한 판 더 하면 훨씬 잘할 거예요.';
}

/** 끝났을 때 읽어 줄 한 줄 */
export function endAnnouncement(s: EndSummary): string {
  const head = s.reason === 'time' ? '끝! 칼퇴 시간이에요.' : '끝! 하트를 다 썼어요.';
  const best = s.newBest ? ' 최고 기록이에요!' : '';
  return `${head} ${s.score}점, 승급 별 ${s.stars}개, 최고 연속 ${s.bestCombo}개.${best}`;
}
