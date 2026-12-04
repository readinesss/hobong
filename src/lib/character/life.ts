/** 법정 인사계산과 분리한 사용자 기록 및 공통 생활 성장. */
import { isValidYmd, parseHm } from '../calc/date.ts';

export const ROLES = ['civil', 'worker', 'intern', 'rest', 'other'] as const;
export type LifeRole = (typeof ROLES)[number];
export const ROLE_NAMES: Record<LifeRole, string> = {
  civil: '공무원',
  worker: '공무직',
  intern: '인턴',
  rest: '휴식 중',
  other: '기타·미정',
};
export const ROUTES = ['unknown', 'policeGeneral', 'generalThenPolice', 'other'] as const;
export type EntryRoute = (typeof ROUTES)[number];
export const ROUTE_NAMES: Record<EntryRoute, string> = {
  unknown: '미정·직접 기록',
  policeGeneral: '일반직 경찰청 구분모집 (경찰행정직 행정관)',
  generalThenPolice: '일반행정 일반모집 후 경찰청 근무',
  other: '그 밖의 입직 경로',
};
export interface WorkRecord {
  role: LifeRole;
  route: EntryRoute;
  title: string;
  field: string;
  start: string;
  end: string;
  workStart: string;
  workEnd: string;
  rest: number | null;
  pay: number | null;
  payUnit: 'month' | 'hour' | 'day' | 'year';
  leave: number | null;
  payday: number | null;
}
export interface LifeData {
  version: 1;
  current: WorkRecord | null;
  history: WorkRecord[];
  days: string[];
}
export const emptyLife = (): LifeData => ({ version: 1, current: null, history: [], days: [] });
export const emptyWork = (): WorkRecord => ({
  role: 'other',
  route: 'unknown',
  title: '',
  field: '',
  start: '',
  end: '',
  workStart: '',
  workEnd: '',
  rest: null,
  pay: null,
  payUnit: 'month',
  leave: null,
  payday: null,
});
const object = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const text = (v: unknown, max: number): v is string => typeof v === 'string' && v.length <= max;
const integer = (v: unknown, max: number, min = 0): v is number | null =>
  v === null || (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max);
const date = (v: unknown): v is string => v === '' || isValidYmd(v);
const hm = (v: unknown): v is string =>
  typeof v === 'string' && (v === '' || parseHm(v) !== null);

export function workMinutes(record: WorkRecord): number | null {
  const a = parseHm(record.workStart);
  const b = parseHm(record.workEnd);
  if (a === null || b === null || a === b || record.rest === null) return null;
  const duration = (b - a + 1440) % 1440;
  return record.rest <= duration ? duration - record.rest : null;
}

export function readWork(value: unknown): WorkRecord | null {
  const v = object(value);
  if (!v) return null;
  if (
    !ROLES.some((x) => x === v.role) ||
    !ROUTES.some((x) => x === v.route) ||
    !text(v.title, 40) ||
    !text(v.field, 80) ||
    !date(v.start) ||
    !date(v.end) ||
    (v.start !== '' && v.end !== '' && v.end < v.start) ||
    !hm(v.workStart) ||
    !hm(v.workEnd) ||
    !integer(v.rest, 1440) ||
    !integer(v.pay, 1_000_000_000) ||
    !['month', 'hour', 'day', 'year'].some((x) => x === v.payUnit) ||
    !integer(v.leave, 10_000_000) ||
    !integer(v.payday, 31, 1)
  ) {
    return null;
  }
  return {
    role: v.role as LifeRole,
    route: v.route as EntryRoute,
    title: v.title,
    field: v.field,
    start: v.start,
    end: v.end,
    workStart: v.workStart,
    workEnd: v.workEnd,
    rest: v.rest,
    pay: v.pay,
    payUnit: v.payUnit as WorkRecord['payUnit'],
    leave: v.leave,
    payday: v.payday,
  };
}

export function readLife(raw: string): LifeData | null {
  if (raw.length > 600_000) return null;
  try {
    const v = object(JSON.parse(raw));
    if (!v || v.version !== 1 || !Array.isArray(v.history) || !Array.isArray(v.days)) return null;
    if (v.history.length > 100 || v.days.length > 36_600) return null;
    const current = v.current === null ? null : readWork(v.current);
    const history = v.history.map(readWork);
    if ((v.current !== null && !current) || history.some((x) => x === null)) return null;
    if (!v.days.every(isValidYmd)) return null;
    return {
      version: 1,
      current,
      history: history as WorkRecord[],
      days: [...new Set<string>(v.days)].sort(),
    };
  } catch {
    return null;
  }
}

export function recordWork(data: LifeData, work: WorkRecord): LifeData | null {
  const current = readWork(work);
  if (!current) return null;
  if (data.current && data.history.length >= 100) return null;
  return {
    ...data,
    current,
    history: data.current ? [...data.history, data.current] : data.history,
  };
}

export function bond(data: LifeData, day: string): LifeData {
  if (!isValidYmd(day) || data.days.includes(day) || data.days.length >= 36_600) return data;
  return { ...data, days: [...data.days, day].sort() };
}

export const FORMS = ['egg', 'chick', 'fledgling', 'bird', 'phoenix'] as const;
export function lifeForm(days: number): (typeof FORMS)[number] {
  if (days >= 60) return 'phoenix';
  if (days >= 30) return 'bird';
  if (days >= 7) return 'fledgling';
  return days >= 1 ? 'chick' : 'egg';
}
