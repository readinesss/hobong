import { describe, expect, it } from 'vitest';
import {
  bond,
  emptyLife,
  emptyWork,
  lifeForm,
  readLife,
  recordWork,
  workMinutes,
} from '../../src/lib/character/life.ts';

describe('공통 생활 성장과 근무 기록', () => {
  it('직종 전환은 교감 기록과 이전 조건을 보존한다', () => {
    const start = bond(emptyLife(), '2026-12-04');
    const a = recordWork(start, { ...emptyWork(), role: 'intern', leave: 0 });
    if (!a) throw new Error('record');
    const b = recordWork(a, { ...emptyWork(), role: 'civil', route: 'policeGeneral' });
    if (!b) throw new Error('record');
    expect(b.days).toEqual(start.days);
    expect(b.history[0]?.leave).toBe(0);
    expect(b.current?.leave).toBeNull();
    expect(readLife(JSON.stringify(b))).toEqual(b);
    expect(bond(b, '2026-12-04')).toBe(b);
    expect(lifeForm(60)).toBe('phoenix');
  });

  it('공간과 기관별 조건을 보존하고 비공무원의 입직 경로를 분리한다', () => {
    const data = recordWork(
      { ...emptyLife(), room: 'garden' },
      {
        ...emptyWork(),
        role: 'worker',
        route: 'policeGeneral',
        conditions: [{ name: '특별휴가', value: '120분' }],
      },
    );
    expect(data?.current?.route).toBe('unknown');
    expect(data?.current?.conditions).toEqual([{ name: '특별휴가', value: '120분' }]);
    expect(readLife(JSON.stringify(data))?.room).toBe('garden');
  });

  it('잘못된 값과 미래 버전을 받아들이지 않는다', () => {
    expect(readLife('{"version":2}')).toBeNull();
    expect(recordWork(emptyLife(), { ...emptyWork(), pay: -1 })).toBeNull();
    expect(
      recordWork(emptyLife(), { ...emptyWork(), start: '2026-12-05', end: '2026-12-04' }),
    ).toBeNull();
  });

  it('자정을 넘기는 근무시간과 미확인을 구별한다', () => {
    expect(workMinutes({ ...emptyWork(), workStart: '22:00', workEnd: '06:00', rest: 60 })).toBe(
      420,
    );
    expect(workMinutes(emptyWork())).toBeNull();
  });
});
