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

const HOBBY_MOMENTS: Record<CareAction, PlayMoment> = {
  care: {
    activity: '추억의 책갈피 살펴보기',
    line: '함께 남긴 추억을 펼쳐 보고 있어요.',
    motion: 'peek',
    smile: true,
  },
  rest: {
    activity: '햇볕 아래 쉬기',
    line: '잠깐 햇볕을 쬐며 쉬고 있어요.',
    motion: 'sway',
    smile: false,
  },
  learn: {
    activity: '좋아하는 책 탐구',
    line: '책에서 새로운 것을 발견하고 있어요.',
    motion: 'peek',
    smile: false,
  },
  play: {
    activity: '좋아하는 놀이 연습',
    line: '좋아하는 놀이를 연습하고 있어요!',
    motion: 'hop',
    smile: true,
  },
};

/** A hobby can appear without assigning the pet a fictional personality. */
export function companionRoutine(
  style: PlayStyle | undefined,
  hour: number,
  hobby?: CareAction | null,
): PlayMoment | null {
  if (style) return playMoment(style, hour, hobby);
  return hour >= 12 && hour < 18 && hobby ? HOBBY_MOMENTS[hobby] : null;
}

export function routineIdle(moment: PlayMoment, previous: IdleAction | null): IdleAction {
  const first = moment.motion;
  return first !== previous ? first : first === 'peek' ? 'sway' : 'peek';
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
  if (afternoon && hobby) return HOBBY_MOMENTS[hobby];
  const greeting = social ? '같이 ' : '곁에서 ';
  const line = practical
    ? greeting + (planned ? '오늘의 작은 계획을 세워요.' : '재미있는 방법을 찾아봐요.')
    : greeting + (imaginative ? '우리만의 이야기를 만들어요.' : '따뜻한 추억을 남겨요.');
  return {
    activity: ordinaryActivity,
    line,
    motion: social ? 'hop' : imaginative ? 'peek' : 'sway',
    smile: !practical,
  };
}

export function playIdle(
  style: PlayStyle,
  previous: IdleAction | null,
  hour: number,
  hobby?: CareAction | null,
): IdleAction {
  return routineIdle(playMoment(style, hour, hobby), previous);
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
