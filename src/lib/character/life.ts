/** 법정 인사계산과 분리한 사용자 기록 및 공통 생활 성장. */
import { isValidYmd, parseHm } from '../calc/date.ts';
import { readPayroll, type PayStatement } from '../store/payroll.ts';

export const ROLES = [
  'civil',
  'worker',
  'intern',
  'fixedWorker',
  'publicEmployee',
  'employee',
  'rest',
  'other',
] as const;
export type LifeRole = (typeof ROLES)[number];
export const ROLE_NAMES: Record<LifeRole, string> = {
  civil: '공무원',
  worker: '공무직',
  intern: '인턴',
  fixedWorker: '기간제근로자',
  publicEmployee: '공공기관 직원',
  employee: '민간 근로자',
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
export const SCOPES = [
  '직접 기록',
  '국가 일반직·우정직',
  '지방 일반직',
  '국가 연구직·지도직',
  '지방 연구직·지도직',
  '군무원',
  '국회',
  '법원',
  '헌법재판소',
  '선거관리위원회',
  '전문경력관·임기제',
  '경찰·소방·해양경찰',
  '교원·외무·그 밖의 특정직',
] as const;
export type WorkScope = (typeof SCOPES)[number];
export const ROOMS = ['office', 'garden', 'night'] as const;
export type Room = (typeof ROOMS)[number];
export const ROOM_NAMES: Record<Room, string> = {
  office: '따뜻한 일터',
  garden: '초록빛 휴식처',
  night: '별빛 일터',
};
export interface CustomCondition {
  name: string;
  value: string;
}
export const LEDGER_KINDS = ['leave', 'pay', 'leaveCredit'] as const;
export type LedgerKind = (typeof LEDGER_KINDS)[number];
export interface LedgerEntry {
  day: string;
  kind: LedgerKind;
  amount: number;
  note: string;
  voided?: true;
}
export interface WorkRecord {
  role: LifeRole;
  route: EntryRoute;
  title: string;
  field: string;
  catalogNote: string;
  scope: WorkScope;
  agency: string;
  recruitment: string;
  arrangement: string;
  schedule: string;
  weeklyDays: number | null;
  conditions: CustomCondition[];
  start: string;
  end: string;
  workStart: string;
  workEnd: string;
  rest: number | null;
  pay: number | null;
  payUnit: 'month' | 'hour' | 'day' | 'year';
  leave: number | null;
  leaveAt: string;
  initialGrant: number | null;
  initialUsed: number | null;
  initialDayMinutes: number | null;
  ledger: LedgerEntry[];
  payday: number | null;
}
export const DECORATIONS = ['plant', 'lamp', 'books', 'star'] as const;
export type Decoration = (typeof DECORATIONS)[number];
export const DECORATION_NAMES: Record<Decoration, string> = {
  plant: '작은 화분',
  lamp: '따뜻한 등불',
  books: '추억 책장',
  star: '별빛 장식',
};
export function unlockedDecorations(days: number): Decoration[] {
  return DECORATIONS.filter((_, i) => days >= ([1, 7, 30, 60][i] ?? Infinity));
}
export const CARE_ACTIONS = ['care', 'rest', 'learn', 'play'] as const;
export type CareAction = (typeof CARE_ACTIONS)[number];
export interface Memory {
  day: string;
  action: CareAction;
}
export interface Placement {
  x: number;
  y: number;
}
export const DEFAULT_PLACEMENTS: Record<Decoration, Placement> = {
  plant: { x: 12, y: 53 },
  lamp: { x: 105, y: 54 },
  books: { x: 8, y: 39 },
  star: { x: 95, y: 11 },
};
export const DECORATION_SIZE: Record<Decoration, Placement> = {
  plant: { x: 13, y: 21 },
  lamp: { x: 12, y: 22 },
  books: { x: 20, y: 8 },
  star: { x: 9, y: 9 },
};
export function placementOf(data: LifeData, id: Decoration): Placement {
  return data.placements[id] ?? DEFAULT_PLACEMENTS[id];
}
export function moveDecoration(data: LifeData, id: Decoration, dx: number, dy: number): LifeData {
  if (!data.decorations.includes(id) || !Number.isInteger(dx) || !Number.isInteger(dy)) return data;
  const point = placementOf(data, id);
  const size = DECORATION_SIZE[id];
  const x = Math.max(0, Math.min(160 - size.x, point.x + dx));
  const y = Math.max(0, Math.min(80 - size.y, point.y + dy));
  if (x === point.x && y === point.y) return data;
  return { ...data, placements: { ...data.placements, [id]: { x, y } } };
}
export interface LifeData {
  version: 1;
  current: WorkRecord | null;
  history: WorkRecord[];
  days: string[];
  room: Room;
  decorations: Decoration[];
  placements: Partial<Record<Decoration, Placement>>;
  memories: Memory[];
  payroll: PayStatement[];
}
export const emptyLife = (): LifeData => ({
  version: 1,
  current: null,
  history: [],
  days: [],
  room: 'office',
  decorations: [],
  placements: {},
  memories: [],
  payroll: [],
});
export const emptyWork = (): WorkRecord => ({
  role: 'other',
  route: 'unknown',
  title: '',
  field: '',
  catalogNote: '',
  scope: '직접 기록',
  agency: '',
  recruitment: '',
  arrangement: '',
  schedule: '',
  weeklyDays: null,
  conditions: [],
  start: '',
  end: '',
  workStart: '',
  workEnd: '',
  rest: null,
  pay: null,
  payUnit: 'month',
  leave: null,
  leaveAt: '',
  initialGrant: null,
  initialUsed: null,
  initialDayMinutes: null,
  ledger: [],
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
const hm = (v: unknown): v is string => typeof v === 'string' && (v === '' || parseHm(v) !== null);

export function workMinutes(record: WorkRecord): number | null {
  const a = parseHm(record.workStart);
  const b = parseHm(record.workEnd);
  if (a === null || b === null || a === b || !integer(record.rest, 1440) || record.rest === null)
    return null;
  const duration = (b - a + 1440) % 1440;
  return record.rest <= duration ? duration - record.rest : null;
}

/** 계약에 기재된 일정만 환산한다. 법정 소정근로·주휴·가산수당 산정이 아니다. */
export function weeklyWorkMinutes(work: WorkRecord): number | null {
  const minutes = workMinutes(work);
  if (minutes === null || !integer(work.weeklyDays, 7) || work.weeklyDays === null) return null;
  return minutes * work.weeklyDays;
}

/** 입력한 기간의 단순 계약급여 참고값. 실제 지급·세금·가산수당과 별개. */
export function contractPayEstimate(work: WorkRecord, days: number | null): number | null {
  if (!integer(work.pay, 1_000_000_000) || work.pay === null) return null;
  if (work.payUnit === 'month') return work.pay;
  if (work.payUnit === 'year') return Math.round(work.pay / 12);
  if (days === null || !Number.isInteger(days) || days < 0 || days > 31) return null;
  if (work.payUnit === 'day') return work.pay * days;
  const minutes = workMinutes(work);
  return minutes === null ? null : Math.round((work.pay * minutes * days) / 60);
}

/** 확인된 부여·사용량에서만 기준 잔액을 만든다. 사용일을 생성하지 않는다. */
export function initialLeave(
  work: WorkRecord,
  grant: number | null,
  used: number | null,
  dayMinutes: number | null,
): WorkRecord | null {
  if (
    !integer(grant, 10_000_000) ||
    !integer(used, 10_000_000) ||
    !integer(dayMinutes, 1440, 1) ||
    grant === null ||
    used === null ||
    !isValidYmd(work.leaveAt)
  )
    return null;
  return {
    ...work,
    initialGrant: grant,
    initialUsed: used,
    initialDayMinutes: dayMinutes,
    leave: grant - used,
  };
}

function readLedgerEntry(value: unknown): LedgerEntry | null {
  const v = object(value);
  if (!v || !isValidYmd(v.day) || !LEDGER_KINDS.some((kind) => kind === v.kind)) return null;
  if (
    typeof v.amount !== 'number' ||
    !Number.isInteger(v.amount) ||
    v.amount <= 0 ||
    v.amount > (v.kind === 'pay' ? 1_000_000_000 : 10_000_000) ||
    !text(v.note, 100)
  ) {
    return null;
  }
  if (v.voided !== undefined && v.voided !== true) return null;
  return {
    day: v.day,
    kind: v.kind as LedgerKind,
    amount: v.amount,
    note: v.note,
    ...(v.voided === true ? { voided: true } : {}),
  };
}

/** 사용자가 확인한 기준일 종료 잔액 + 이후 기록만. 법정 연차 발생/수당 산정 아님. */
export function manualLeaveBalance(work: WorkRecord, asOf?: string): number | null {
  if (work.leave === null || !isValidYmd(work.leaveAt)) return null;
  if (asOf !== undefined && (!isValidYmd(asOf) || asOf < work.leaveAt)) return null;
  return work.ledger.reduce((total, entry) => {
    if (entry.voided || entry.day <= work.leaveAt || entry.kind === 'pay') return total;
    if (asOf !== undefined && entry.day > asOf) return total;
    return total + (entry.kind === 'leaveCredit' ? entry.amount : -entry.amount);
  }, work.leave);
}

export function appendLedger(work: WorkRecord, value: LedgerEntry): WorkRecord | null {
  const entry = readLedgerEntry(value);
  if (!entry || work.ledger.length >= 2000) return null;
  if ((work.start && entry.day < work.start) || (work.end && entry.day > work.end)) return null;
  return { ...work, ledger: [...work.ledger, entry] };
}

/** 정정은 원문을 보존한 채 취소 상태로 표시한다. 같은 원본을 다시 취소하지 않는다. */
export function voidLedger(work: WorkRecord, index: number): WorkRecord | null {
  const entry = work.ledger[index];
  if (!Number.isInteger(index) || !entry || entry.voided) return null;
  return {
    ...work,
    ledger: work.ledger.map((item, i) => (i === index ? { ...item, voided: true } : item)),
  };
}

export function recordedPay(work: WorkRecord, asOf?: string): number {
  if (asOf !== undefined && !isValidYmd(asOf)) return 0;
  return work.ledger.reduce(
    (sum, entry) =>
      sum +
      (entry.kind === 'pay' && !entry.voided && (asOf === undefined || entry.day <= asOf)
        ? entry.amount
        : 0),
    0,
  );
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
    !integer(v.leave, 10_000_000, -10_000_000) ||
    !integer(v.payday, 31, 1)
  ) {
    return null;
  }
  const scope = v.scope ?? '직접 기록';
  const catalogNote = v.catalogNote ?? '';
  const agency = v.agency ?? '';
  const recruitment = v.recruitment ?? '';
  const arrangement = v.arrangement ?? '';
  const schedule = v.schedule ?? '';
  const rawConditions = v.conditions ?? [];
  const leaveAt = v.leaveAt ?? '';
  const rawLedger = v.ledger ?? [];
  const weeklyDays = v.weeklyDays ?? null;
  const initialGrant = v.initialGrant ?? null;
  const initialUsed = v.initialUsed ?? null;
  const initialDayMinutes = v.initialDayMinutes ?? null;
  if (
    !SCOPES.some((x) => x === scope) ||
    !text(catalogNote, 200) ||
    !text(agency, 80) ||
    !text(recruitment, 100) ||
    !text(arrangement, 80) ||
    !text(schedule, 100) ||
    !date(leaveAt) ||
    !integer(weeklyDays, 7) ||
    !integer(initialGrant, 10_000_000) ||
    !integer(initialUsed, 10_000_000) ||
    !integer(initialDayMinutes, 1440, 1) ||
    (initialGrant === null) !== (initialUsed === null) ||
    (initialGrant !== null &&
      (!isValidYmd(leaveAt) || v.leave !== initialGrant - (initialUsed ?? 0))) ||
    (initialGrant === null && initialDayMinutes !== null) ||
    !Array.isArray(rawLedger) ||
    rawLedger.length > 2000 ||
    !Array.isArray(rawConditions) ||
    rawConditions.length > 20
  ) {
    return null;
  }
  const conditions: CustomCondition[] = [];
  for (const item of rawConditions) {
    const entry = object(item);
    if (!entry || !text(entry.name, 40) || !text(entry.value, 100)) return null;
    if (entry.name.trim() || entry.value.trim()) {
      conditions.push({ name: entry.name, value: entry.value });
    }
  }
  const ledger: LedgerEntry[] = [];
  for (const item of rawLedger) {
    const entry = readLedgerEntry(item);
    if (!entry) return null;
    ledger.push(entry);
  }
  return {
    role: v.role as LifeRole,
    route: v.role === 'civil' ? (v.route as EntryRoute) : 'unknown',
    title: v.title,
    field: v.field,
    catalogNote,
    scope: scope as WorkScope,
    agency,
    recruitment,
    arrangement,
    schedule,
    weeklyDays,
    conditions,
    start: v.start,
    end: v.end,
    workStart: v.workStart,
    workEnd: v.workEnd,
    rest: v.rest,
    pay: v.pay,
    payUnit: v.payUnit as WorkRecord['payUnit'],
    leave: v.leave,
    leaveAt,
    initialGrant,
    initialUsed,
    initialDayMinutes,
    ledger,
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
    const room = v.room ?? 'office';
    if (!ROOMS.some((x) => x === room)) return null;
    const days = [...new Set<string>(v.days)].sort();
    const decorations = v.decorations ?? [];
    const memories = v.memories ?? [];
    if (!Array.isArray(decorations) || !Array.isArray(memories) || memories.length > 36_600)
      return null;
    const unlocked = unlockedDecorations(days.length);
    if (!decorations.every((x) => unlocked.some((id) => id === x))) return null;
    const rawPlacements = object(v.placements ?? {});
    if (!rawPlacements) return null;
    const placements: LifeData['placements'] = {};
    for (const [key, value] of Object.entries(rawPlacements)) {
      const id = DECORATIONS.find((item) => item === key);
      const point = object(value);
      if (
        !id ||
        !unlocked.includes(id) ||
        !point ||
        typeof point.x !== 'number' ||
        typeof point.y !== 'number' ||
        !Number.isInteger(point.x) ||
        !Number.isInteger(point.y) ||
        point.x < 0 ||
        point.y < 0 ||
        point.x + DECORATION_SIZE[id].x > 160 ||
        point.y + DECORATION_SIZE[id].y > 80
      )
        return null;
      placements[id] = { x: point.x, y: point.y };
    }
    const payroll = readPayroll(v.payroll ?? []);
    if (!payroll) return null;
    const memoryMap = new Map<string, Memory>();
    const daySet = new Set(days);
    for (const item of memories) {
      const entry = object(item);
      if (
        !entry ||
        !isValidYmd(entry.day) ||
        !daySet.has(entry.day) ||
        !CARE_ACTIONS.some((id) => id === entry.action) ||
        memoryMap.has(entry.day)
      )
        return null;
      memoryMap.set(entry.day, { day: entry.day, action: entry.action as CareAction });
    }
    return {
      version: 1,
      current,
      history: history as WorkRecord[],
      days,
      room: room as Room,
      decorations: DECORATIONS.filter((id) => decorations.includes(id)),
      placements,
      memories: [...memoryMap.values()].sort((a, b) => a.day.localeCompare(b.day)),
      payroll,
    };
  } catch {
    return null;
  }
}

export function recordWork(data: LifeData, work: WorkRecord): LifeData | null {
  const current = readWork(work);
  if (!current) return null;
  if (JSON.stringify(current) === JSON.stringify(data.current)) return data;
  if (data.current && data.history.length >= 100) return null;
  return {
    ...data,
    current,
    history: data.current ? [...data.history, data.current] : data.history,
  };
}

export function bond(data: LifeData, day: string, action: CareAction = 'care'): LifeData {
  if (!isValidYmd(day) || data.days.includes(day) || data.days.length >= 36_600) return data;
  if (!CARE_ACTIONS.includes(action)) return data;
  return {
    ...data,
    days: [...data.days, day].sort(),
    memories: [...data.memories, { day, action }].sort((a, b) => a.day.localeCompare(b.day)),
  };
}

export const FORMS = ['egg', 'chick', 'fledgling', 'bird', 'phoenix'] as const;
export function lifeForm(days: number): (typeof FORMS)[number] {
  if (days >= 60) return 'phoenix';
  if (days >= 30) return 'bird';
  if (days >= 7) return 'fledgling';
  return days >= 1 ? 'chick' : 'egg';
}
