import type { LifeRole } from '../character/life.ts';

export type FormMeetingKey = 'nickname' | 'birthDate' | 'hireDate' | 'nextStepDate';
type MeetingReaction = 'heart' | 'star' | 'calendar' | 'tag' | 'hop' | 'nudge';
interface MeetingReply {
  line: string;
  reaction: MeetingReaction;
}

const FORM: Record<FormMeetingKey, MeetingReply> = {
  nickname: { line: '우리의 작은 이름표가 생겼어요!', reaction: 'heart' },
  birthDate: { line: '그날은 작은 서랍에 소중히 넣어 둘게요.', reaction: 'star' },
  hireDate: { line: '우리 달력의 첫 장을 펼쳤어요.', reaction: 'calendar' },
  nextStepDate: { line: '함께 기다릴 날에 책갈피를 꽂았어요.', reaction: 'calendar' },
};

export function formMeeting(key: FormMeetingKey): MeetingReply {
  return FORM[key];
}

/** Work reactions never receive actual wages, dates or personal identifiers. */
export function workMeeting(
  role: LifeRole,
  step: number,
  hasStart: boolean,
  hasEnd: boolean,
): MeetingReply {
  if (step === -1) {
    return { line: '작은 알 속에서 기다렸어요. 우리 이야기를 함께 시작해요!', reaction: 'heart' };
  }
  if (step === 0) {
    if (role === 'intern')
      return { line: '새로운 배움의 수첩을 펼쳤어요!', reaction: 'star' };
    if (role === 'worker')
      return { line: '일터에 함께 갈 작은 가방을 챙겼어요!', reaction: 'tag' };
    return { line: '우리만의 이야기를 담을 수첩을 펼쳤어요.', reaction: 'tag' };
  }
  if (hasStart && hasEnd)
    return { line: '달력에 시작과 끝 책갈피를 꽂았어요.', reaction: 'calendar' };
  if (hasStart) return { line: '달력의 첫 장을 함께 펼쳐요.', reaction: 'calendar' };
  return { line: '빈 달력도 괜찮아요. 천천히 채워요.', reaction: 'nudge' };
}
