import { describe, expect, it } from 'vitest';
import { formMeeting, workMeeting } from '../../src/lib/onboarding/meeting.ts';

describe('공통 첫 만남 반응', () => {
  it('일괄 입력의 완료 항목에 맞는 몸짓을 선택한다', () => {
    expect(formMeeting('nickname').reaction).toBe('heart');
    expect(formMeeting('birthDate').reaction).toBe('star');
    expect(formMeeting('hireDate').reaction).toBe('calendar');
  });

  it('공무직과 인턴의 일터 이야기를 구분한다', () => {
    expect(workMeeting('worker', 0, false, false).line).toContain('가방');
    expect(workMeeting('intern', 0, false, false).line).toContain('수첩');
  });

  it('기간 미입력은 벌점이나 실패가 아니다', () => {
    expect(workMeeting('intern', 1, false, false).reaction).toBe('nudge');
    expect(workMeeting('intern', 1, true, true).reaction).toBe('calendar');
  });
});
