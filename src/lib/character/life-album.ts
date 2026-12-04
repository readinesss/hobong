import { isValidYmd } from '../calc/date.ts';
import type { CareAction, LifeData } from './life.ts';

export interface CivilAlbumDates {
  hireDate: string;
  rankDate: string;
  retirementDate: string | null;
  leaves: readonly { date: string; hours: number }[];
}
export type AlbumKind =
  'firstCare' | 'care' | 'hire' | 'rank' | 'retirement' | 'workStart' | 'workEnd' | 'leave' | 'pay';
export interface AlbumEntry {
  key: string;
  day: string;
  kind: AlbumKind;
  title: string;
}
const TITLES: Record<AlbumKind, string> = {
  firstCare: '우리의 첫 교감',
  care: '함께한 교감',
  hire: '임용일 기록',
  rank: '현재 직급의 임용일 기록',
  retirement: '계산상 정년일',
  workStart: '일터 시작일 기록',
  workEnd: '계약 종료일 기록',
  leave: '휴가 사용 기록',
  pay: '실제 명세·지급 기록',
};
const ACTION_LABEL: Record<CareAction, string> = {
  care: '마음을 나눈 날',
  rest: '함께 쉬어 간 날',
  learn: '함께 배운 날',
  play: '함께 놀았던 날',
};

/** A read-only timeline. No scheduled payments, invented past visits or cancelled ledger entries. */
export function lifeAlbum(data: LifeData, today: string, civil?: CivilAlbumDates): AlbumEntry[] {
  if (!isValidYmd(today)) return [];
  const entries = new Map<string, AlbumEntry>();
  function add(day: string, kind: AlbumKind, title = TITLES[kind]) {
    if (!isValidYmd(day) || day > today) return;
    const key = day + ':' + kind;
    if (!entries.has(key)) entries.set(key, { key, day, kind, title });
  }
  const memories = new Map(data.memories.map((memory) => [memory.day, memory.action]));
  const days = [...new Set(data.days.filter((day) => isValidYmd(day) && day <= today))].sort();
  for (const [index, day] of days.entries()) {
    const action = memories.get(day);
    add(
      day,
      index === 0 ? 'firstCare' : 'care',
      index === 0 ? '우리의 첫 교감' : action ? ACTION_LABEL[action] : '함께한 날 · 행동 미기록',
    );
  }
  if (civil) {
    add(civil.hireDate, 'hire');
    if (civil.rankDate > civil.hireDate) add(civil.rankDate, 'rank');
    if (civil.retirementDate) add(civil.retirementDate, 'retirement');
    for (const leave of civil.leaves) if (leave.hours > 0) add(leave.date, 'leave');
  }
  for (const work of [...data.history, ...(data.current ? [data.current] : [])]) {
    if (work.role === 'rest') continue;
    if (isValidYmd(work.start) && isValidYmd(work.end) && work.end < work.start) continue;
    add(work.start, 'workStart');
    add(work.end, 'workEnd');
  }
  // A corrected current work snapshot overrides an earlier copy of the same ledger entry.
  // Legacy work records have no episode ID. Match identical indexed entries with the same role, agency and start only.
  const ledger = new Map<string, { day: string; kind: string; amount: number; voided?: true }>();
  for (const work of [...data.history, ...(data.current ? [data.current] : [])]) {
    for (const [index, entry] of work.ledger.entries()) {
      const key = JSON.stringify([
        work.role,
        work.agency,
        work.start,
        index,
        entry.day,
        entry.kind,
        entry.amount,
        entry.note,
      ]);
      ledger.set(key, entry);
    }
  }
  for (const entry of ledger.values()) {
    if (entry.voided || entry.amount <= 0) continue;
    if (entry.kind === 'leave') add(entry.day, 'leave');
    if (entry.kind === 'pay') add(entry.day, 'pay');
  }
  for (const statement of data.payroll) {
    if (statement.kind === 'actual') add(statement.paidOn, 'pay');
  }
  return [...entries.values()].sort(
    (a, b) => b.day.localeCompare(a.day) || a.kind.localeCompare(b.kind),
  );
}

export const HOBBY_NAMES: Record<CareAction, string> = {
  care: '마음 나누기',
  rest: '느긋한 휴식',
  learn: '독서와 탐구',
  play: '놀이와 모험',
};
export function companionHobby(data: LifeData, today: string) {
  const recordedDays = [
    ...new Set(data.days.filter((day) => isValidYmd(today) && isValidYmd(day) && day <= today)),
  ].sort();
  const knownDays = new Set(recordedDays);
  const memories = data.memories
    .filter((memory) => knownDays.has(memory.day))
    .sort((a, b) => a.day.localeCompare(b.day));
  const days = recordedDays.length;
  const counts: Record<CareAction, number> = { care: 0, rest: 0, learn: 0, play: 0 };
  const seen = new Set<string>();
  for (const memory of memories.slice().reverse()) {
    if (seen.has(memory.day)) continue;
    seen.add(memory.day);
    counts[memory.action] += 1;
    if (seen.size >= 30) break;
  }
  const ranked = (Object.keys(counts) as CareAction[]).sort((a, b) => counts[b] - counts[a]);
  const top = ranked[0] as CareAction;
  const second = ranked[1] as CareAction;
  const hobby = counts[top] >= 3 && counts[top] > counts[second] ? top : null;
  const milestones = [1, 7, 30, 60, 100, 365, 730, 1095, 1825, 3650, 7300].filter(
    (value) => days >= value,
  );
  return { days, hobby, counts, milestones, first: recordedDays[0] ?? null };
}
