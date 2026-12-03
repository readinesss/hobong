/** 저장된 경력 기준일만 보여 주는 연대기. 예상 승진이나 놀이 기록을 받지 않는다. */
import { isValidYmd, type Ymd } from './calc/date.ts';
import type { Profile } from './store/schema.ts';

export type ChronicleProfile = Pick<
  Profile,
  'hireDate' | 'rankDate' | 'rank' | 'stepAsOf' | 'step'
>;

export interface ChronicleEntry {
  id: 'hire' | 'rank' | 'step';
  date: Ymd;
  title: string;
}

export function careerChronicle(profile: ChronicleProfile, today: Ymd): ChronicleEntry[] {
  const { hireDate, rankDate, rank, stepAsOf, step } = profile;
  if (!isValidYmd(today) || !isValidYmd(hireDate) || hireDate > today) return [];
  const entries: ChronicleEntry[] = [{ id: 'hire', date: hireDate, title: '첫 임용' }];
  if (rank !== null && isValidYmd(rankDate) && rankDate > hireDate && rankDate <= today) {
    entries.push({ id: 'rank', date: rankDate, title: '현 직급·계급 임용' });
  }
  if (
    isValidYmd(stepAsOf) &&
    stepAsOf >= hireDate &&
    stepAsOf <= today &&
    Number.isInteger(step) &&
    step > 0
  ) {
    entries.push({ id: 'step', date: stepAsOf, title: `${step}호봉 기록 기준일` });
  }
  // 같은 날짜는 입력 순서(임용, 직급, 호봉)를 유지한다.
  return entries.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}
