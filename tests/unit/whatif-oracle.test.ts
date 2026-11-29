/**
 * '만약에' 비교(#42) 독립 재계산 대조. 기대값 쪽은 앱 코드를 부르지 않는다:
 * 규정 데이터(data/2026.json)를 직접 읽고, 날짜도 따로 만든 Date.UTC 셈으로 하루씩 더한다.
 *
 * 독립 셈의 가정(앱 설명서 부록 U 와 같은 말을 따로 옮겼다):
 * - 봉급은 날마다 '그날의 월 봉급 ÷ 그 달 일수'(달 가운데 바뀌면 일할).
 * - 정기승급: 다음 승급일부터 12개월마다 한 호봉, 최고호봉에서 멈춘다.
 * - 승진: 고른 달 1일. 그날 호봉(그날 승급 포함)에서 1을 빼고(1호봉은 1), 승진한 계급의 최고호봉을 넘지 않는다.
 *   승진 뒤에도 승급일은 같은 주기.
 * - 정년(일반직): 60세가 되는 날이 1~6월이면 6월 30일, 7~12월이면 12월 31일.
 * - 남은 월급날 차이 = 두 끝나는 달의 달 수 차이(끝나는 날은 늘 말일이고 지급일은 그 달 안이다).
 *
 * 앱은 [임용일~승진 전날]과 [승진일~끝]을 따로 원 미만 버림해 더하므로 정확한 차이와 2원까지 어긋날 수 있다.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Calendar } from '../../src/lib/calc/calendar.ts';
import { compareWhatIf } from '../../src/lib/calc/whatif.ts';
import { rulesFor } from '../../src/lib/rules/index.ts';

const data = JSON.parse(readFileSync(join(process.cwd(), 'data', '2026.json'), 'utf8')) as {
  salary: { table: Record<string, number[]> };
  promotion: { minService: { monthsByGrade: Record<string, number> } };
};
const TABLE = data.salary.table;
const LADDER = ['9', '8', '7', '6', '5', '4', '3', '2', '1'];

// ── 따로 만든 날짜 셈 ──
const dayMs = 86_400_000;
const toDay = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / dayMs;
const fromDay = (n: number) => new Date(n * dayMs).toISOString().slice(0, 10);
const dim = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const pad = (n: number) => String(n).padStart(2, '0');
/** y-m-d 에서 k 달 뒤(그 달에 그날이 없으면 말일로 — 시드는 1~28일만 쓴다) */
function plusMonths(s: string, k: number): string {
  const i = +s.slice(0, 4) * 12 + (+s.slice(5, 7) - 1) + k;
  const y = Math.floor(i / 12);
  const m = (i % 12) + 1;
  return `${y}-${pad(m)}-${pad(Math.min(+s.slice(8, 10), dim(y, m)))}`;
}
const monthIndex = (s: string) => +s.slice(0, 4) * 12 + +s.slice(5, 7) - 1;
const monthEnd = (ym: string) => `${ym}-${pad(dim(+ym.slice(0, 4), +ym.slice(5, 7)))}`;

/** 결정적 의사난수(mulberry32) */
function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Case {
  today: string;
  birth: string;
  hire: string;
  rank: string;
  step: number;
  next: string;
  promote: string | null;
  retire: string | null;
}

/** date 까지(그날 포함) 지난 승급일 수(next 부터 12개월마다) */
function raisesBy(next: string, date: string): number {
  let n = 0;
  while (plusMonths(next, 12 * n) <= date) n += 1;
  return n;
}

function oracle(c: Case) {
  const birthY = +c.birth.slice(0, 4) + 60;
  const birthM = +c.birth.slice(5, 7);
  const baseEnd = birthM <= 6 ? `${birthY}-06-30` : `${birthY}-12-31`;
  const altEnd = c.retire ? monthEnd(c.retire) : baseEnd;
  const baseRow = TABLE[c.rank]!;
  const stepOn = (d: string) => Math.min(baseRow.length, c.step + raisesBy(c.next, d));
  const at = c.promote ? `${c.promote}-01` : null;
  let promoted: { rank: string; step: number } | null = null;
  if (at) {
    const to = LADDER[LADDER.indexOf(c.rank) + 1]!;
    promoted = { rank: to, step: Math.min(TABLE[to]!.length, Math.max(1, stepOn(at) - 1)) };
  }
  const daily = (amount: number, d: string) => amount / dim(+d.slice(0, 4), +d.slice(5, 7));
  const baseOn = (d: string) => daily(baseRow[stepOn(d) - 1]!, d);
  const altOn = (d: string) => {
    if (!at || !promoted || d < at) return baseOn(d);
    const r = TABLE[promoted.rank]!;
    const s = Math.min(r.length, promoted.step + raisesBy(c.next, d) - raisesBy(c.next, at));
    return daily(r[s - 1]!, d);
  };
  let diff = 0;
  const last = Math.max(toDay(baseEnd), toDay(altEnd));
  for (let n = toDay(c.today) + 1; n <= last; n += 1) {
    const d = fromDay(n);
    diff += (d <= altEnd ? altOn(d) : 0) - (d <= baseEnd ? baseOn(d) : 0);
  }
  const monthly =
    at && promoted ? TABLE[promoted.rank]![promoted.step - 1]! - baseRow[stepOn(at) - 1]! : null;
  return {
    baseEnd,
    altEnd,
    diff,
    monthly,
    paydays: monthIndex(altEnd) - monthIndex(baseEnd),
    fromStep: at ? stepOn(at) : null,
    toStep: promoted?.step ?? null,
  };
}

function makeCases(count: number): Case[] {
  const r = rng(42);
  const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  const out: Case[] = [];
  while (out.length < count) {
    const today = `2026-${pad(int(1, 12))}-${pad(int(1, 28))}`;
    const age = int(25, 55);
    const birth = `${2026 - age}-${pad(int(1, 12))}-${pad(int(1, 28))}`;
    const years = int(6, Math.min(30, age - 20));
    const hire = `${2026 - years}-${pad(int(1, 12))}-${pad(int(1, 28))}`;
    if (hire >= today) continue;
    const rank = LADDER[int(0, 6)]!;
    const max = TABLE[rank]!.length;
    const step = int(1, max);
    // 다음 승급일: 오늘 뒤 12개월 안(승급기간보다 멀지 않게)
    const next = plusMonths(today, int(0, 11)).slice(0, 8) + pad(int(1, 28));
    if (next <= today || next > plusMonths(today, 12)) continue;
    const birthY = +birth.slice(0, 4) + 60;
    const endIdx = monthIndex(+birth.slice(5, 7) <= 6 ? `${birthY}-06-30` : `${birthY}-12-31`);
    const firstIdx = monthIndex(today) + 1;
    if (endIdx <= firstIdx + 2) continue;
    const ym = (i: number) => `${Math.floor(i / 12)}-${pad((i % 12) + 1)}`;
    const kind = out.length % 4; // 0: 승진만, 1: 퇴직만, 2: 둘 다, 3: 비움
    let retire: string | null = null;
    let promote: string | null = null;
    if (kind === 1 || kind === 2) retire = ym(int(firstIdx, endIdx));
    // 승진소요최저연수: 현 계급 임용일을 임용일로 두면(시드가 그렇다) 6년 이상 재직이라 다 채웠다
    const cap = retire ? monthIndex(`${retire}-01`) : endIdx;
    if (kind === 0 || kind === 2) promote = ym(int(firstIdx, cap));
    out.push({ today, birth, hire, rank, step, next, promote, retire });
  }
  return out;
}

const cal = new Calendar(rulesFor);
const overrides = { longServiceDate: null, seniorDate: null, rankLimitDate: null };

describe('만약에 비교: 앱 계산과 독립 재계산 대조(120건)', () => {
  const cases = makeCases(120);
  it('경우의 수가 고르게 섞였다', () => {
    expect(cases).toHaveLength(120);
    expect(cases.filter((c) => c.promote && !c.retire).length).toBeGreaterThanOrEqual(25);
    expect(cases.filter((c) => !c.promote && c.retire).length).toBeGreaterThanOrEqual(25);
    expect(cases.filter((c) => c.promote && c.retire).length).toBeGreaterThanOrEqual(25);
    expect(new Set(cases.map((c) => c.rank)).size).toBeGreaterThanOrEqual(5);
    // 최고호봉에서 승진하는 경우도 들어 있다
    expect(cases.some((c) => c.promote && oracle(c).fromStep === TABLE[c.rank]!.length)).toBe(true);
  });
  for (const [i, c] of cases.entries()) {
    it(`#${i + 1} ${c.rank}급 ${c.step}호봉 · 오늘 ${c.today} · 승진 ${c.promote ?? '-'} · 퇴직 ${c.retire ?? '-'}`, () => {
      const want = oracle(c);
      const got = compareWhatIf({
        rules: rulesFor,
        cal,
        profile: {
          track: 'general',
          payTable: 'table3',
          rank: c.rank as '9',
          rankDate: c.hire,
          hireDate: c.hire,
          birthDate: c.birth,
          step: c.step,
          nextStepDate: c.next,
          stepAsOf: c.today,
          overrides,
        },
        payday: 20,
        today: c.today,
        baseEnd: want.baseEnd,
        baseBasis: 'retirement',
        promoteMonth: c.promote,
        retireMonth: c.retire,
      });
      if (got === null || 'issue' in got) throw new Error(JSON.stringify(got));
      expect(got.base.end).toBe(want.baseEnd);
      expect(got.alt.end).toBe(want.altEnd);
      expect(Math.abs(got.totalDiff - want.diff)).toBeLessThanOrEqual(2);
      expect(got.paydaysDiff).toBe(want.paydays);
      expect(got.monthlyDiff).toBe(want.monthly);
      expect(got.promotion?.fromStep ?? null).toBe(want.fromStep);
      expect(got.promotion?.toStep ?? null).toBe(want.toStep);
    });
  }
});
