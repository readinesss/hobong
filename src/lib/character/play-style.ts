import type { CareAction } from './life.ts';
import type { IdleAction } from './nest.ts';

export const PLAY_STYLES = [
  'ISTJ',
  'ISFJ',
  'INFJ',
  'INTJ',
  'ISTP',
  'ISFP',
  'INFP',
  'INTP',
  'ESTP',
  'ESFP',
  'ENFP',
  'ENTP',
  'ESTJ',
  'ESFJ',
  'ENFJ',
  'ENTJ',
] as const;
export type PlayStyle = (typeof PLAY_STYLES)[number];

export function isPlayStyle(value: unknown): value is PlayStyle {
  return PLAY_STYLES.some((style) => style === value);
}

export const PLAY_AXES = [
  { letters: ['E', 'I'], labels: ['먼저 다가가기', '혼자 쉬어 가기'] },
  { letters: ['S', 'N'], labels: ['일상 관찰', '새로운 상상'] },
  { letters: ['T', 'F'], labels: ['해결책 찾기', '마음 나누기'] },
  { letters: ['J', 'P'], labels: ['일과 계획', '즉흥 탐험'] },
] as const;

export interface PlayMoment {
  activity: string;
  line: string;
  motion: IdleAction;
  smile: boolean;
}

/** Fictional pet preferences, not a psychological assessment of its owner. */
export function playMoment(style: PlayStyle, hour: number, hobby?: CareAction | null): PlayMoment {
  const social = style[0] === 'E';
  const imaginative = style[1] === 'N';
  const practical = style[2] === 'T';
  const planned = style[3] === 'J';
  const morning = hour >= 6 && hour < 12;
  const afternoon = hour >= 12 && hour < 18;
  const ordinaryActivity = morning
    ? planned
      ? '작은 일정표 정리'
      : '새로운 놀이 찾기'
    : afternoon
      ? imaginative
        ? '상상의 책 펼치기'
        : '방 안의 물건 관찰'
      : social
        ? '함께 쉬어 갈 준비'
        : '조용히 둥지 정리';
  const hobbyActivity: Record<CareAction, string> = {
    care: '추억의 책갈피 살펴보기',
    rest: '햇볕 아래 쉬기',
    learn: '좋아하는 책 탐구',
    play: '좋아하는 놀이 연습',
  };
  const activity = afternoon && hobby ? hobbyActivity[hobby] : ordinaryActivity;
  const greeting = social ? '같이 ' : '곁에서 ';
  const line = practical
    ? greeting + (planned ? '오늘의 작은 계획을 세워요.' : '재미있는 방법을 찾아봐요.')
    : greeting + (imaginative ? '우리만의 이야기를 만들어요.' : '따뜻한 추억을 남겨요.');
  return {
    activity,
    line,
    motion:
      afternoon && hobby === 'learn'
        ? 'peek'
        : afternoon && hobby === 'rest'
          ? 'sway'
          : social
            ? 'hop'
            : imaginative
              ? 'peek'
              : 'sway',
    smile: !practical,
  };
}

export function playIdle(
  style: PlayStyle,
  previous: IdleAction | null,
  hour: number,
  hobby?: CareAction | null,
): IdleAction {
  const first = playMoment(style, hour, hobby).motion;
  if (first !== previous) return first;
  return first === 'peek' ? 'sway' : 'peek';
}

export function playReply(style: PlayStyle, action: CareAction): string {
  const warm = style[2] === 'F';
  const shared = style[0] === 'E' ? '함께 ' : '나란히 ';
  if (action === 'care') return warm ? '마음이 포근해졌어요!' : '좋은 추억 한 칸을 채웠어요!';
  if (action === 'rest') return shared + '잠깐 쉬어 가요.';
  if (action === 'learn')
    return shared + (style[1] === 'N' ? '새로운 생각을 펼쳐요!' : '작은 발견을 기록해요!');
  return shared + (style[3] === 'P' ? '새 놀이를 찾아요!' : '오늘의 놀이를 즐겨요!');
}
