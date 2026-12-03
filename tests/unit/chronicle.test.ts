import { describe, expect, it } from 'vitest';
import { careerChronicle, type ChronicleProfile } from '../../src/lib/chronicle.ts';

const profile: ChronicleProfile = {
  hireDate: '2022-09-01',
  rankDate: '2024-07-01',
  rank: '8',
  stepAsOf: '2026-11-24',
  step: 5,
};

describe('공직 연대기', () => {
  it('저장된 기록만 날짜순으로 표시하고 입력 객체를 바꾸지 않는다', () => {
    const before = JSON.stringify(profile);
    const entries = careerChronicle(profile, '2026-11-25');
    expect(entries.map((entry) => entry.id)).toEqual(['hire', 'rank', 'step']);
    expect(entries.map((entry) => entry.date)).toEqual(['2022-09-01', '2024-07-01', '2026-11-24']);
    expect(JSON.stringify(profile)).toBe(before);
  });

  it('미래 기록 및 임용 전 기준일을 제외한다', () => {
    expect(careerChronicle(profile, '2022-09-01').map((entry) => entry.id)).toEqual(['hire']);
    expect(careerChronicle(profile, '2022-08-31')).toEqual([]);
    const invalid = { ...profile, rankDate: '2021-01-01', stepAsOf: '2020-01-01' };
    expect(careerChronicle(invalid, '2026-11-25').map((entry) => entry.id)).toEqual(['hire']);
  });

  it('임용일과 같은 직급 기록이나 직급이 없는 직종은 중복하지 않는다', () => {
    const initial = { ...profile, rankDate: profile.hireDate };
    expect(careerChronicle(initial, '2026-11-25').map((entry) => entry.id)).toEqual([
      'hire',
      'step',
    ]);
    const noRank = { ...profile, rank: null };
    expect(careerChronicle(noRank, '2026-11-25').map((entry) => entry.id)).toEqual([
      'hire',
      'step',
    ]);
  });
});
