/** Personal payroll records. No entitlement inference or automatic transfer to statutory calculations. */
import { isValidYmd } from '../calc/date.ts';

export const PAY_KINDS = ['actual', 'estimate', 'scenario'] as const;
export type PayKind = (typeof PAY_KINDS)[number];
export type PaySide = 'pay' | 'deduction';
export const PAY_LABELS: Record<PayKind, string> = {
  actual: '실제 명세',
  estimate: '예상 기록',
  scenario: '가상 비교',
};
export const PAY_ITEMS = {
  pay: [
    '봉급·기본급',
    '대우공무원수당',
    '정근수당',
    '정근수당가산금',
    '성과상여금',
    '가족수당',
    '자녀학비보조수당',
    '주택수당',
    '육아휴직수당',
    '특수지근무수당',
    '위험근무수당',
    '특수업무수당',
    '기술정보수당',
    '기술정보수당 가산금',
    '업무대행수당',
    '시간외근무수당',
    '야간근무수당',
    '휴일근무수당',
    '관리업무수당',
    '직급보조비',
    '정액급식비',
    '명절휴가비',
    '연가보상비',
  ],
  deduction: [
    '소득세',
    '지방소득세',
    '일반기여금',
    '국민연금',
    '건강보험료',
    '장기요양보험료',
    '고용보험료',
    '공제회',
    '노조비',
  ],
} as const;
export interface PayRow {
  side: PaySide;
  name: string;
  amount: number | null;
  basis: string;
}
export interface PayStatement {
  month: string;
  paidOn: string;
  label: string;
  kind: PayKind;
  complete: boolean;
  rows: PayRow[];
  declaredGross: number | null;
  declaredDeduction: number | null;
  declaredNet: number | null;
}
export const emptyStatement = (month: string): PayStatement => ({
  month,
  paidOn: '',
  label: '정기급여',
  kind: 'actual',
  complete: false,
  rows: [],
  declaredGross: null,
  declaredDeduction: null,
  declaredNet: null,
});
const object = (v: unknown): Record<string, unknown> | null =>
  v !== null && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
const text = (v: unknown, limit: number): v is string => typeof v === 'string' && v.length <= limit;
const money = (v: unknown): v is number | null =>
  v === null || (typeof v === 'number' && Number.isSafeInteger(v) && Math.abs(v) <= 1_000_000_000);
const subtotal = (name: string): boolean =>
  /^(?:보수계|공제계|일반공제계|기타공제계|총지급액|총보수|실수령액|차인지급액|합계|소계|지급합계|공제합계|총액)$/.test(
    name.replace(/[\s<>()[\]·]/g, ''),
  );

export function readPayRow(value: unknown): PayRow | null {
  const v = object(value);
  if (
    !v ||
    (v.side !== 'pay' && v.side !== 'deduction') ||
    !text(v.name, 80) ||
    !v.name.trim() ||
    subtotal(v.name) ||
    !money(v.amount) ||
    !text(v.basis, 200)
  )
    return null;
  return { side: v.side, name: v.name.trim(), amount: v.amount, basis: v.basis };
}
export function readStatement(value: unknown): PayStatement | null {
  const v = object(value);
  if (
    !v ||
    typeof v.month !== 'string' ||
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(v.month) ||
    !isValidYmd(v.month + '-01') ||
    typeof v.paidOn !== 'string' ||
    (v.paidOn !== '' && !isValidYmd(v.paidOn)) ||
    !text(v.label, 60) ||
    !v.label.trim() ||
    !PAY_KINDS.some((kind) => kind === v.kind) ||
    typeof v.complete !== 'boolean' ||
    !Array.isArray(v.rows) ||
    v.rows.length < 1 ||
    v.rows.length > 80 ||
    !money(v.declaredGross) ||
    !money(v.declaredDeduction) ||
    !money(v.declaredNet)
  )
    return null;
  const rows: PayRow[] = [];
  for (const item of v.rows) {
    const row = readPayRow(item);
    if (!row) return null;
    rows.push(row);
  }
  return {
    month: v.month,
    paidOn: v.paidOn,
    label: v.label.trim(),
    kind: v.kind as PayKind,
    complete: v.complete,
    rows,
    declaredGross: v.declaredGross,
    declaredDeduction: v.declaredDeduction,
    declaredNet: v.declaredNet,
  };
}
export function readPayroll(value: unknown): PayStatement[] | null {
  if (!Array.isArray(value) || value.length > 240) return null;
  const out: PayStatement[] = [];
  for (const item of value) {
    const statement = readStatement(item);
    if (!statement) return null;
    out.push(statement);
  }
  return out;
}
export function statementKey(s: PayStatement): string {
  return JSON.stringify([s.month, s.paidOn, s.label, s.kind]);
}
export function latestStatements(records: PayStatement[]): PayStatement[] {
  // A correction is the most recent revision, not the first insertion of its key.
  const seen = new Set<string>();
  const latest: PayStatement[] = [];
  for (let i = records.length - 1; i >= 0; i -= 1) {
    const statement = records[i]!;
    const key = statementKey(statement);
    if (seen.has(key)) continue;
    seen.add(key);
    latest.push(statement);
  }
  return latest;
}
export function appendStatement(
  records: PayStatement[],
  draft: PayStatement,
): PayStatement[] | null {
  const valid = readStatement(draft);
  if (!valid || summarizeStatement(valid).checks.includes(false)) return null;
  const last = latestStatements(records).find((s) => statementKey(s) === statementKey(valid));
  if (last && JSON.stringify(last) === JSON.stringify(valid)) return records;
  return records.length >= 240 ? null : [...records, valid];
}
export function summarizeStatement(s: PayStatement) {
  const sum = (side: PaySide) => {
    const rows = s.rows.filter((r) => r.side === side);
    return rows.some((r) => r.amount == null)
      ? null
      : rows.reduce((n, r) => n + (r.amount ?? 0), 0);
  };
  const gross = sum('pay');
  const deduction = sum('deduction');
  const net = s.complete && gross !== null && deduction !== null ? gross - deduction : null;
  const check = (value: number | null, declared: number | null) =>
    !s.complete || value === null || declared == null ? null : value === declared;
  return {
    gross,
    deduction,
    net,
    checks: [
      check(gross, s.declaredGross),
      check(deduction, s.declaredDeduction),
      check(net, s.declaredNet),
    ],
  };
}

/** Local TSV import. All-or-nothing, no totals, no guessing missing values. */
export function parsePayTsv(raw: string): PayRow[] | null {
  if (!raw.trim() || raw.length > 32_000) return null;
  const lines = raw.trim().split(/\r?\n/);
  if (lines.length > 80) return null;
  const rows: PayRow[] = [];
  for (const line of lines) {
    const cols = line.split('\t');
    if (cols.length !== 3 && cols.length !== 4) return null;
    const side = cols[0]?.trim();
    const number = cols[2]?.trim() ?? '';
    const validNumber = /^-?(?:\d+|\d{1,3}(?:,\d{3})+)$/.test(number);
    if (!validNumber && number !== '미확인') return null;
    const row = readPayRow({
      side: side === '지급' ? 'pay' : side === '공제' ? 'deduction' : '',
      name: cols[1],
      amount: validNumber ? Number(number.replaceAll(',', '')) : null,
      basis: cols[3] ?? '',
    });
    if (!row) return null;
    rows.push(row);
  }
  return rows;
}

/** 2026-10-02 국가공무원 수당규정 제6조의2 제1항의 단순 상한 모형.
 * 실제 선발·예산·감액·별도 가산 및 승진 봉급 확인은 사용자 책임. 원 단위 절사 전 값.
 */
export const SENIOR_ALLOWANCE_SOURCE = { law: 'allowance', article: '제6조의2제1항' } as const;

export function seniorAllowanceCap(base: number, promoted: number): number | null {
  if (
    !Number.isSafeInteger(base) ||
    !Number.isSafeInteger(promoted) ||
    base <= 0 ||
    promoted < base ||
    base > 1_000_000_000 ||
    promoted > 1_000_000_000
  )
    return null;
  return Math.min((base * 41) / 1000, promoted - base);
}

/** Verified reference ceilings only; never assign an entitlement or a paid amount. */
export const TECH_ALLOWANCE_SOURCE = { law: 'allowance', article: '별표 11 제1호' } as const;
export const CERT_LEVELS = [
  'unknown',
  'none',
  'professional',
  'masterEngineer',
  'engineer',
  'industrial',
] as const;
export type CertLevel = (typeof CERT_LEVELS)[number];
export type Eligibility = 'unknown' | 'yes' | 'no';

export function technologyCeiling(
  rank: number,
  eligible: Eligibility,
  certificate: CertLevel,
): { base: number | null; addition: number | null } {
  if (eligible === 'no') return { base: 0, addition: 0 };
  if (eligible !== 'yes' || !Number.isInteger(rank) || rank < 1 || rank > 9)
    return { base: null, addition: null };
  const limits: Record<CertLevel, number | null> = {
    unknown: null,
    none: 0,
    professional: 50000,
    masterEngineer: 30000,
    engineer: 30000,
    industrial: 20000,
  };
  return {
    base: rank <= 5 ? 50000 : rank <= 7 ? 30000 : 20000,
    addition: limits[certificate] ?? null,
  };
}

const referenceBase = (n: number | null): n is number =>
  n !== null && Number.isSafeInteger(n) && n > 0 && n <= 1_000_000_000;

/** 2026 employee rates, raw mathematical amounts before caps, rounding, reductions and settlement. */
export function insuranceReference(
  year: number,
  pensionBase: number | null,
  healthBase: number | null,
) {
  if (year !== 2026) return { pension: null, health: null, care: null };
  return {
    pension: referenceBase(pensionBase) ? (pensionBase * 9) / 100 : null,
    health: referenceBase(healthBase) ? (healthBase * 3595) / 100000 : null,
    care: referenceBase(healthBase) ? (healthBase * 9448) / 2000000 : null,
  };
}

/** Compare two distinct confirmed actual statements, not an inferred monthly total. */
export function compareActual(a: PayStatement, b: PayStatement) {
  if (a.kind !== 'actual' || b.kind !== 'actual' || a.month === b.month) return null;
  const x = summarizeStatement(a);
  const y = summarizeStatement(b);
  if (x.net === null || y.net === null || x.checks.includes(false) || y.checks.includes(false))
    return null;
  return {
    gross: (y.gross ?? 0) - (x.gross ?? 0),
    deduction: (y.deduction ?? 0) - (x.deduction ?? 0),
    net: y.net - x.net,
  };
}

/** Latest actual statements for one payroll month; never combine with work ledger or forecasts. */
export function monthlyActual(records: PayStatement[], month: string, confirmedSeparate: boolean) {
  const actuals = latestStatements(records).filter(
    (item) => item.month === month && item.kind === 'actual',
  );
  const complete = actuals.filter((item) => {
    const summary = summarizeStatement(item);
    return item.complete && summary.net !== null && !summary.checks.includes(false);
  });
  const ready = confirmedSeparate && actuals.length > 0 && complete.length === actuals.length;
  const totals = ready
    ? complete.reduce(
        (sum, item) => {
          const value = summarizeStatement(item);
          return {
            gross: sum.gross + (value.gross ?? 0),
            deduction: sum.deduction + (value.deduction ?? 0),
            net: sum.net + (value.net ?? 0),
          };
        },
        { gross: 0, deduction: 0, net: 0 },
      )
    : null;
  return { count: actuals.length, incomplete: actuals.length - complete.length, totals };
}

/** Keep original item labels and distinguish payments from deductions, even if their names match. */
export function monthlyActualItems(
  records: PayStatement[],
  month: string,
  confirmedSeparate: boolean,
) {
  if (!monthlyActual(records, month, confirmedSeparate).totals) return null;
  const entries = new Map<string, { side: PaySide; name: string; amount: number; rows: number }>();
  for (const statement of latestStatements(records)) {
    if (statement.kind !== 'actual' || statement.month !== month) continue;
    for (const row of statement.rows) {
      const key = JSON.stringify([row.side, row.name]);
      const previous = entries.get(key);
      entries.set(key, {
        side: row.side,
        name: row.name,
        amount: (previous?.amount ?? 0) + (row.amount ?? 0),
        rows: (previous?.rows ?? 0) + 1,
      });
    }
  }
  return [...entries.values()].sort((a, b) =>
    a.side === b.side ? a.name.localeCompare(b.name, 'ko') : a.side === 'pay' ? -1 : 1,
  );
}
