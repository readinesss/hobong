import { describe, expect, it } from 'vitest';
import {
  PLAY_STYLES,
  companionRoutine,
  routineIdle,
  isPlayStyle,
  playMoment,
  playIdle,
  playReply,
} from '../../src/lib/character/play-style.ts';
import { changeNest, newNest, readNest } from '../../src/lib/character/nest.ts';

describe('호봉이 놀이 성향', () => {
  it('16가지 조합이 존재하며 네 축이 일과와 대사에 반영된다', () => {
    expect(new Set(PLAY_STYLES).size).toBe(16);
    expect(PLAY_STYLES.every((value) => /^[EI][SN][TF][JP]$/.test(value))).toBe(true);
    expect(playMoment('INTJ', 9).activity).toContain('일정표');
    expect(playMoment('ENFP', 9).activity).toContain('놀이');
    expect(playMoment('INTJ', 14).activity).toContain('상상');
    expect(playMoment('ISTJ', 14).activity).toContain('관찰');
    expect(playMoment('ENFP', 14).smile).toBe(true);
    expect(playMoment('ENTP', 14).smile).toBe(false);
    expect(playIdle('ENFP', 'hop', 14)).not.toBe('hop');
    expect(playReply('INTJ', 'care')).not.toBe(playReply('ISFJ', 'care'));
  });

  it('취미 활동과 표정·동작을 일치시키며 성향 선택을 강제하지 않는다', () => {
    expect(companionRoutine(undefined, 14, null)).toBeNull();
    expect(companionRoutine(undefined, 9, 'play')).toBeNull();
    const play = companionRoutine(undefined, 14, 'play');
    expect(play).toMatchObject({ motion: 'hop', smile: true });
    expect(play?.line).toContain('놀이');
    expect(playMoment('INTJ', 14, 'rest')).toMatchObject({ motion: 'sway', smile: false });
    expect(playMoment('ENFP', 14, 'learn')).toMatchObject({ motion: 'peek', smile: false });
    expect(routineIdle(play!, 'hop')).not.toBe('hop');
    expect(playMoment('INTJ', 14, 'care').line).toContain('추억');
  });

  it('기존 설정을 보존하고 선택·해제 및 잘못된 입력을 처리한다', () => {
    expect(isPlayStyle('XXXX')).toBe(false);
    const old = { ...newNest(), followMemory: true, collection: ['sun' as const] };
    const selected = changeNest(old, { kind: 'playStyle', value: 'INTJ' });
    expect(readNest(JSON.parse(JSON.stringify(selected)))).toEqual(selected);
    expect(changeNest(selected, { kind: 'playStyle', value: null })).toEqual(old);
  });
});
