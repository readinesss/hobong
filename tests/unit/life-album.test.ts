import { describe, expect, it } from 'vitest';
import { emptyLife, emptyWork, bond } from '../../src/lib/character/life.ts';
import { emptyStatement } from '../../src/lib/store/payroll.ts';
import { companionHobby, lifeAlbum } from '../../src/lib/character/life-album.ts';
import { playMoment } from '../../src/lib/character/play-style.ts';

describe('인생 앨범', () => {
  it('과거 입력일과 실제 교감 날짜를 구분하고 미래·예정 급여일은 제외한다', () => {
    const data = bond(emptyLife(), '2026-12-02', 'learn');
    data.current = {
      ...emptyWork(),
      role: 'intern',
      start: '2026-11-01',
      end: '2027-01-31',
      payday: 2,
    };
    const album = lifeAlbum(data, '2026-12-04', {
      hireDate: '2022-01-01',
      rankDate: '2024-01-01',
      retirementDate: '2050-01-01',
      leaves: [],
    });
    expect(album.map((entry) => entry.kind)).toEqual(['firstCare', 'workStart', 'rank', 'hire']);
    expect(album.some((entry) => entry.kind === 'pay')).toBe(false);
  });
  it('수정 원장·중복 명세·예상 명세를 정확히 구분한다', () => {
    const data = emptyLife();
    const entry = { day: '2026-12-01', kind: 'leave' as const, amount: 60, note: '' };
    const work = { ...emptyWork(), role: 'worker' as const, start: '2026-11-01', ledger: [entry] };
    data.history = [work];
    data.current = { ...work, ledger: [{ ...entry, voided: true }] };
    data.payroll = [
      { ...emptyStatement('2026-12'), paidOn: '2026-12-02' },
      { ...emptyStatement('2026-12'), paidOn: '2026-12-02', label: '추가' },
      { ...emptyStatement('2026-12'), paidOn: '2026-12-03', kind: 'estimate' },
    ];
    expect(lifeAlbum(data, '2026-12-04').map((e) => [e.day, e.kind])).toEqual([
      ['2026-12-02', 'pay'],
      ['2026-11-01', 'workStart'],
    ]);
  });
  it('같은 날 동일한 원장 항목 중 하나만 취소했다면 남은 기록은 표시한다', () => {
    const data = emptyLife();
    const entry = { day: '2026-12-01', kind: 'leave' as const, amount: 60, note: '' };
    data.current = {
      ...emptyWork(),
      role: 'worker',
      start: '2026-11-01',
      ledger: [entry, { ...entry, voided: true }],
    };
    expect(lifeAlbum(data, '2026-12-04').filter((e) => e.kind === 'leave')).toHaveLength(1);
  });
  it('옛 교감 날짜에 세부 행동 기록이 없더라도 기념일을 보존한다', () => {
    const data = emptyLife();
    data.days = [
      '2026-11-01',
      '2026-11-02',
      '2026-11-03',
      '2026-11-04',
      '2026-11-05',
      '2026-11-06',
      '2026-11-07',
      '2027-01-01',
    ];
    expect(companionHobby(data, '2026-12-04')).toMatchObject({
      days: 7,
      milestones: [1, 7],
      hobby: null,
      first: '2026-11-01',
    });
    const album = lifeAlbum(data, '2026-12-04');
    expect(album).toHaveLength(7);
    expect(album.find((entry) => entry.kind === 'firstCare')?.day).toBe('2026-11-01');
    expect(album[0]?.title).toBe('함께한 날 · 행동 미기록');
  });
  it('취미는 실제 기록에서만 발견하며 쉬어도 기존 기념일을 유지한다', () => {
    let data = emptyLife();
    for (const day of ['2026-11-01', '2026-11-02', '2026-11-03']) data = bond(data, day, 'learn');
    expect(companionHobby(data, '2026-11-02').hobby).toBeNull();
    const result = companionHobby(data, '2026-12-04');
    expect(result).toMatchObject({ days: 3, hobby: 'learn', milestones: [1], first: '2026-11-01' });
    expect(playMoment('ENFP', 14, result.hobby)).toMatchObject({
      activity: '좋아하는 책 탐구',
      motion: 'peek',
    });
  });
});

it('미래·고아 행동을 취미에 포함하지 않고 장기 교감 기념일을 보존한다', () => {
  const data = emptyLife();
  data.days = Array.from({ length: 730 }, (_, i) =>
    new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10),
  );
  data.memories = ['2026-01-01', '2026-01-02', '2026-01-03'].map((day) => ({
    day,
    action: 'play',
  }));
  const result = companionHobby(data, '2026-12-04');
  expect(result.days).toBe(730);
  expect(result.hobby).toBeNull();
  expect(result.milestones).toContain(730);
  expect(companionHobby(data, 'invalid').days).toBe(0);
});
