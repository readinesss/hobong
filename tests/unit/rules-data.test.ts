/**
 * 규정 데이터 검증.
 * - data/<연도>.json 의 형식·일관성
 * - 봉급표를 법령 원문 발췌본(docs/sources)과 대조
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildRegistry, resolveRules, RulesError } from '../../src/lib/rules/resolve.ts';
import {
  EXTRA_PAY_TABLE_IDS,
  FEATURE_KEYS,
  PAY_TABLE_IDS,
  RULE_SECTION_KEYS,
  TRACK_IDS,
  isAvailable,
  type Avail,
  type FeatureKey,
  type LadderId,
  type RetirementRules,
  type RulesFile,
  type SourceRef,
  type TrackRules,
} from '../../src/lib/rules/types.ts';
import { addDays, dayOfWeek, diffDays, isValidYmd, type Ymd } from '../../src/lib/calc/date.ts';
import { diligencePeriodMonths, diligenceQualifies } from '../../src/lib/calc/bonus.ts';
import { ZERO_SPAN, diligenceYears } from '../../src/lib/calc/career-span.ts';
import { promotedStep } from '../../src/lib/calc/promotion.ts';
import { LIMITS, PRIOR_SERVICE_KINDS } from '../../src/lib/store/schema.ts';

const ROOT = process.cwd();
const DATA_DIR = join(ROOT, 'data');
const files: RulesFile[] = readdirSync(DATA_DIR)
  .filter((f) => /^\d{4}\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(join(DATA_DIR, f), 'utf8')) as RulesFile);
const registry = buildRegistry(files);
const r2026 = resolveRules(registry, 2026);

/** 모든 근거: 'source' 칸과 직종의 적용 근거(tracks.items.*.applies 의 값) */
function collectSources(value: unknown, out: SourceRef[] = []): SourceRef[] {
  if (Array.isArray(value)) value.forEach((v) => collectSources(v, out));
  else if (value && typeof value === 'object') {
    for (const [key, v] of Object.entries(value)) {
      if (key === 'source') out.push(v as SourceRef);
      else if (key === 'applies' && v && typeof v === 'object') {
        for (const ref of Object.values(v)) out.push(ref as SourceRef);
      } else collectSources(v, out);
    }
  }
  return out;
}

/** 직종 구역에서 화면에 찍힐 문구(범위·사유·안내) */
const TRACK_TEXT_KEYS = new Set([
  'scope',
  'reason',
  'pendingReason',
  'workHoursNote',
  'leaveNote',
  'quotaNote',
  'discretionNote',
  'label',
  // 연가보상비 끝수 각주(compRoundingNote.text, #33)
  'text',
]);
function trackTexts(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) value.forEach((v) => trackTexts(v, out));
  else if (value && typeof value === 'object') {
    for (const [key, v] of Object.entries(value)) {
      if (key === 'source' || key === 'applies') continue;
      if (typeof v === 'string' && (TRACK_TEXT_KEYS.has(key) || key === 'note')) {
        if (v) out.push(v);
      } else if (key === 'notes' && Array.isArray(v)) out.push(...(v as string[]));
      else trackTexts(v, out);
    }
  }
  return out;
}

/** 화면(설정 > 근거 법령 등)에 그대로 찍히는 글: 각 근거의 note, 파일 머리의 notes, 직종 문구 */
function screenNotes(file: RulesFile): string[] {
  const out: string[] = [...(file.notes ?? [])];
  for (const source of collectSources(file)) {
    if (source.note) out.push(source.note);
  }
  if (file.tracks) out.push(...trackTexts(file.tracks.items));
  return out;
}

describe('근거 법령 화면에 보이는 설명', () => {
  it.each(files.map((f) => [f.year, f] as const))(
    '%i.json: 개발 메모(내부 버전·파일 이름·저장소 경로·필드 이름·ISO 날짜)가 없다',
    (_year, file) => {
      for (const note of screenNotes(file)) {
        expect(note).not.toMatch(/\bv2\b|화면 안내용|구현상의 가정|\.txt|docs\/|\.json/);
        expect(note).not.toMatch(/\b(salary|pending|status|verified|effective|grace)\b/);
        expect(note).not.toMatch(/\d{4}-\d{2}-\d{2}/);
      }
    },
  );
  it.each(files.map((f) => [f.year, f] as const))(
    '%i.json: 화면 말투(해요체)에 맞춰 한다체 문장으로 끝나지 않는다',
    (_year, file) => {
      for (const note of screenNotes(file)) {
        // '…않는다.', '…했다.', '…이다.' 처럼 끝나는 문장(명사로 끝나는 메모는 괜찮다)
        expect(note, note).not.toMatch(
          /[가-힣](는|ㄴ|한|했|었|았|였|이|있|없|된|운|른|왔|겼|췄|쓴|센|바꾼|않는)다[.)]/,
        );
      }
    },
  );
  it('반영하지 않는 사정(한계)을 밝힌 문장은 남아 있다', () => {
    const file = files.find((f) => f.year === 2026) as RulesFile;
    const limits = screenNotes(file).filter((n) => n.includes('반영하지 않아요'));
    expect(limits.length).toBeGreaterThanOrEqual(10);
    // 서비스의 해석(가정)은 그렇다고 풀어 쓴다
    expect(screenNotes(file).filter((n) => n.includes('이 서비스의')).length).toBeGreaterThan(0);
  });
});

describe('규정 파일 형식', () => {
  it.each(files.map((f) => [f.year, f] as const))('%i.json: 머리 정보', (_year, file) => {
    expect(file.schema).toBe(1);
    expect(file.target).toEqual(files[0]?.target);
    expect(file.target).toEqual({ id: 'national', label: '국가공무원' });
    expect(['verified', 'partial']).toContain(file.status);
    expect(isValidYmd(file.verifiedAt)).toBe(true);
    for (const law of Object.values(file.laws)) {
      expect(law.name.length).toBeGreaterThan(0);
      expect(isValidYmd(law.effective)).toBe(true);
      expect(law.promulgation.length).toBeGreaterThan(0);
      expect(law.url).toMatch(/^https:\/\//);
    }
    if (file.status === 'partial') expect(file.pending?.length).toBeGreaterThan(0);
  });

  it.each(files.map((f) => [f.year, f] as const))(
    '%i.json: 모든 항목에 근거(법령·조항·발췌본)가 있다',
    (year, file) => {
      const laws = resolveRules(registry, year).laws;
      const sources = collectSources(file);
      expect(sources.length).toBeGreaterThan(0);
      for (const source of sources) {
        expect(laws[source.law], `알 수 없는 법령 키: ${source.law}`).toBeDefined();
        expect(source.article.length).toBeGreaterThan(0);
        if (source.revised) expect(isValidYmd(source.revised)).toBe(true);
        expect(source.snapshot, `${source.law} ${source.article}: 발췌본 없음`).toBeTruthy();
        // 발췌본은 그 값이 들어 있는 파일의 연도 디렉터리(docs/sources/<연도>/)에 둔다.
        expect(
          existsSync(join(ROOT, 'docs/sources', String(year), source.snapshot as string)),
          `발췌본 파일 없음: docs/sources/${year}/${source.snapshot}`,
        ).toBe(true);
        for (const extra of source.also ?? []) {
          expect(laws[extra.law], `알 수 없는 법령 키: ${extra.law}`).toBeDefined();
          expect(extra.article.length).toBeGreaterThan(0);
          if (extra.snapshot) {
            expect(
              existsSync(join(ROOT, 'docs/sources', String(year), extra.snapshot)),
              `발췌본 파일 없음: docs/sources/${year}/${extra.snapshot}`,
            ).toBe(true);
          }
        }
      }
    },
  );

  it.each(files.map((f) => [f.year, f] as const))(
    '%i.json: 적어 둔 법령은 모두 어떤 값의 근거로 쓰인다',
    (_year, file) => {
      const used = new Set<string>();
      for (const source of collectSources(file)) {
        used.add(source.law);
        for (const extra of source.also ?? []) used.add(extra.law);
      }
      for (const key of Object.keys(file.laws)) {
        expect(used.has(key), `laws.${key} 를 근거로 쓰는 값이 없다`).toBe(true);
      }
    },
  );

  it.each(files.map((f) => [f.year, f] as const))(
    '%i.json: 법령의 시행일·공포번호가 발췌본 머리말과 같다',
    (year, file) => {
      const laws = resolveRules(registry, year).laws;
      const seen = new Set<string>();
      const check = (lawKey: string, snapshot: string | undefined) => {
        if (!snapshot) return;
        const text = readFileSync(join(ROOT, 'docs/sources', String(year), snapshot), 'utf8');
        const head = text.split('\n').find((line) => line.startsWith('# 출처:')) ?? '';
        const m = /\[시행 (\d{4})\. (\d{1,2})\. (\d{1,2})\.\] \[([^\]]*?제(\d+)호[^\]]*)\]/.exec(
          head,
        );
        if (!m) return; // 달력자료·해석례는 시행일·공포번호가 없다
        const law = laws[lawKey];
        if (!law) throw new Error(`법령 키 없음: ${lawKey}`);
        const effective = `${m[1]}-${String(m[2]).padStart(2, '0')}-${String(m[3]).padStart(2, '0')}`;
        expect(law.effective, `${snapshot} 머리말의 시행일`).toBe(effective);
        expect(law.promulgation, `${snapshot} 머리말의 공포번호`).toContain(`제${m[5]}호`);
        seen.add(lawKey);
      };
      for (const source of collectSources(file)) {
        // 달력자료처럼 다른 문서의 발췌본을 붙인 경우는 보조 근거에서 확인한다
        if (source.snapshot && !/^kasi-/.test(source.snapshot)) check(source.law, source.snapshot);
        for (const extra of source.also ?? []) check(extra.law, extra.snapshot);
      }
      if (year === 2026) {
        expect([...seen].sort()).toEqual(
          [
            'allowance',
            'appointment',
            'appointmentRule',
            'holidayAct',
            'pay',
            'service',
            'serviceDirective',
            'stateOfficialsAct',
            'policeAct',
            'policePromotion',
            'policePromotionRule',
            'policeAppointment',
            'policeService',
            'fireAct',
            'firePromotion',
            'firePromotionRule',
            'fireService',
            'educationAct',
            'teacherLeave',
            'localAct',
            'localAppointment',
            'localPay',
            'localService',
            'localAllowance',
            'localHoliday',
            'payDirective',
            'treasuryAct',
            'localAccountingAct',
            'pension',
            'militaryPension',
          ].sort(),
        );
      }
    },
  );

  it('비율은 0.1% 단위다(금액 계산을 정수로 하기 위한 전제)', () => {
    const rates = [
      ...r2026.allowances.diligence.tiers.map((t) => t.rate),
      r2026.allowances.seniorTreatment.rate,
      r2026.allowances.holidayBonus.rate,
      r2026.leave.compensation.rate,
    ];
    for (const rate of rates)
      expect(Math.abs(rate * 1000 - Math.round(rate * 1000))).toBeLessThan(1e-9);
  });

  it('2026년은 모든 항목이 자기 연도 값이다', () => {
    expect(r2026.meta.fallback).toBe(false);
    expect(r2026.meta.status).toBe('verified');
    for (const key of RULE_SECTION_KEYS) expect(r2026.meta.sectionYear[key]).toBe(2026);
    for (const id of PAY_TABLE_IDS) expect(r2026.meta.payTableYear[id]).toBe(2026);
  });
});

describe('연도 합치기', () => {
  it('2027년: 공휴일만 자기 값, 나머지는 2026년 값을 이어 쓴다', () => {
    const r = resolveRules(registry, 2027);
    expect(r.year).toBe(2027);
    expect(r.meta.fallback).toBe(false);
    expect(r.meta.status).toBe('partial');
    expect(r.meta.sectionYear.holidays).toBe(2027);
    expect(r.meta.sectionYear.salary).toBe(2026);
    expect(r.salary.table).toEqual(r2026.salary.table);
    expect(r.holidays.items[0]?.date).toBe('2027-01-01');
    expect(r.laws.kasi?.effective).toBe('2027-01-01');
    expect(r.laws.pay?.name).toBe('공무원보수규정');
    // 별표 4·8·10·11 도 2026년 표(확정 전)를 이어 쓴다
    const file2027 = files.find((f) => f.year === 2027) as RulesFile;
    expect(file2027.pending).toEqual(expect.arrayContaining(['salary', 'payTables']));
    // 화면(근거 법령)에 찍히는 notes 도 별표 3만이 아니라 직종 봉급표가 함께 확정 전임을 말한다
    expect(file2027.notes?.[0]).toContain('별표 4·8·10·11도 같아요');
    expect(r.meta.sectionYear.payTables).toBe(2026);
    for (const id of PAY_TABLE_IDS) expect(r.meta.payTableYear[id]).toBe(2026);
    expect(r.payTables.items.table10?.table).toEqual(r2026.payTables.items.table10?.table);
  });
  it('봉급표 구역은 표 단위로 합친다(바뀐 표만 넣으면 나머지는 이전 해 표)', () => {
    const base = files.find((f) => f.year === 2026) as RulesFile;
    const t10 = base.payTables?.items.table10;
    if (!t10) throw new Error('table10 없음');
    const next: RulesFile = {
      ...base,
      year: 2031,
      extends: 2026,
      status: 'partial',
      pending: ['payTables'],
      laws: {},
      payTables: { items: { table10: { ...t10, table: { ...t10.table, '순경·소방사': [1] } } } },
    };
    for (const key of RULE_SECTION_KEYS) {
      if (key !== 'payTables') delete (next as unknown as Record<string, unknown>)[key];
    }
    const r = resolveRules(buildRegistry([base, next]), 2031);
    expect(r.meta.payTableYear).toMatchObject({ table3: 2026, table4: 2026, table10: 2031 });
    expect(r.payTables.items.table10?.table['순경·소방사']).toEqual([1]);
    expect(r.payTables.items.table4).toEqual(base.payTables?.items.table4);
    expect(r.meta.sectionYear.payTables).toBe(2031);
  });
  it('파일이 없는 해는 가장 가까운 이전 연도 규정을 쓰되 공휴일은 비운다', () => {
    const r = resolveRules(registry, 2030);
    expect(r.year).toBe(2030);
    expect(r.meta.fallback).toBe(true);
    expect(r.meta.sectionYear.salary).toBe(2026);
    expect(r.holidays.items).toEqual([]);
  });
  it('가장 이른 파일보다 앞선 해는 가장 이른 파일을 쓴다', () => {
    const r = resolveRules(registry, 2010);
    expect(r.meta.fallback).toBe(true);
    expect(r.salary.table['9'][0]).toBe(2_133_000);
    expect(r.holidays.items).toEqual([]);
  });
  it('잘못된 구성은 거부한다', () => {
    const base = files.find((f) => f.year === 2026) as RulesFile;
    expect(() => buildRegistry([base, base])).toThrow(RulesError);
    expect(() => buildRegistry([{ ...base, schema: 2 as unknown as 1 }])).toThrow(RulesError);
    const loop = buildRegistry([
      { ...base, year: 2001, extends: 2002 },
      { ...base, year: 2002, extends: 2001 },
    ]);
    expect(() => resolveRules(loop, 2002)).toThrow(/순환/);
    const partial = buildRegistry([{ ...base, salary: undefined }]);
    expect(() => resolveRules(partial, 2026)).toThrow(/salary/);
    expect(() => resolveRules(buildRegistry([{ ...base, tracks: undefined }]), 2026)).toThrow(
      /tracks/,
    );
    const noT11 = { items: { ...base.payTables?.items, table11: undefined } };
    expect(() =>
      resolveRules(buildRegistry([{ ...base, payTables: noT11 as RulesFile['payTables'] }]), 2026),
    ).toThrow(/table11/);
    expect(() => resolveRules(buildRegistry([]), 2026)).toThrow(RulesError);
  });
});

describe('값의 일관성', () => {
  it('봉급표: 호봉이 오를수록, 직급이 높을수록 많다', () => {
    const table = r2026.salary.table;
    const grades = ['9', '8', '7', '6', '5', '4', '3', '2', '1'] as const;
    for (const g of grades) {
      const row = table[g];
      expect(row.length).toBeGreaterThanOrEqual(23);
      for (let i = 1; i < row.length; i += 1) expect(row[i]).toBeGreaterThan(row[i - 1] as number);
      for (const v of row) expect(v % 100).toBe(0);
    }
    for (let step = 0; step < 23; step += 1) {
      for (let i = 1; i < grades.length; i += 1) {
        expect(table[grades[i] as '9'][step]).toBeGreaterThan(
          table[grades[i - 1] as '9'][step] as number,
        );
      }
    }
    expect(grades.map((g) => table[g].length)).toEqual([31, 31, 31, 32, 30, 28, 27, 25, 23]);
  });

  it('연가 구간은 빈틈없이 이어지고 일수가 늘어난다', () => {
    const tiers = r2026.leave.annual.tiers;
    expect(tiers[0]?.fromMonths).toBe(1);
    for (let i = 1; i < tiers.length; i += 1) {
      expect(tiers[i]?.fromMonths).toBe(tiers[i - 1]?.toMonths);
      expect(tiers[i]?.days).toBeGreaterThan(tiers[i - 1]?.days as number);
    }
    expect(tiers[tiers.length - 1]?.toMonths).toBeNull();
    expect(tiers.map((t) => t.days)).toEqual([11, 15, 16, 17, 20, 21]);
    const adv = r2026.leave.advance.tiers;
    for (let i = 1; i < adv.length; i += 1) expect(adv[i]?.fromMonths).toBe(adv[i - 1]?.toMonths);
  });

  it('정근수당 지급률은 근무연수에 따라 오른다', () => {
    const tiers = r2026.allowances.diligence.tiers;
    for (let i = 1; i < tiers.length; i += 1)
      expect(tiers[i]?.rate).toBeGreaterThan(tiers[i - 1]?.rate as number);
    expect(tiers[tiers.length - 1]).toEqual({ underYears: null, rate: 0.5 });
  });

  it('정년 구간은 1~12월을 빠짐없이 덮는다', () => {
    const months = new Set<number>();
    for (const p of r2026.retirement.periods) {
      for (let m = p.fromMonth; m <= p.toMonth; m += 1) months.add(m);
    }
    expect(months.size).toBe(12);
    expect(r2026.retirement.age).toBe(60);
  });

  it('보수 지급일 기본값은 선택지 안에 있다', () => {
    const days = r2026.payday.options.map((o) => o.day);
    expect(days).toEqual([10, 17, 20, 25]);
    expect(days).toContain(r2026.payday.defaultDay);
  });

  it.each([2026, 2027])('%i년 공휴일: 그 해 날짜, 날짜순, 중복 없음, 대체공휴일은 평일', (year) => {
    const items = resolveRules(registry, year).holidays.items;
    expect(items.length).toBeGreaterThan(15);
    const dates = items.map((h) => h.date);
    expect([...dates].sort()).toEqual(dates);
    expect(new Set(dates).size).toBe(dates.length);
    for (const item of items) {
      expect(isValidYmd(item.date)).toBe(true);
      expect(item.date.startsWith(`${year}-`)).toBe(true);
      if (item.name.startsWith('대체공휴일')) {
        expect([1, 2, 3, 4, 5]).toContain(dayOfWeek(item.date));
      }
    }
    expect(items.filter((h) => h.tag === 'seollal')).toHaveLength(1);
    expect(items.filter((h) => h.tag === 'chuseok')).toHaveLength(1);
    // 고정 공휴일
    for (const md of [
      '01-01',
      '03-01',
      '05-01',
      '05-05',
      '06-06',
      '07-17',
      '08-15',
      '10-03',
      '10-09',
      '12-25',
    ]) {
      expect(dates, `${year}-${md}`).toContain(`${year}-${md}`);
    }
  });

  it('대체공휴일 규칙(관공서공휴일규정 제3조)과 목록이 맞는다', () => {
    // 토·일과 겹치면 대체공휴일이 생기는 날(설·추석 연휴는 일요일만, 현충일·1월 1일은 대상 아님)
    const substitutable = [
      '3·1절',
      '노동절',
      '어린이날',
      '부처님 오신 날',
      '제헌절',
      '광복절',
      '개천절',
      '한글날',
      '기독탄신일',
    ];
    for (const year of [2026, 2027]) {
      const items = resolveRules(registry, year).holidays.items;
      const names = items.map((h) => h.name);
      for (const item of items) {
        const dow = dayOfWeek(item.date);
        // 2026년 노동절·제헌절 규정은 5월부터 시행이라 그 전 날짜에는 영향이 없다(둘 다 금요일).
        if (substitutable.includes(item.name)) {
          const needs = dow === 0 || dow === 6;
          expect(names.includes(`대체공휴일(${item.name})`), `${item.date} ${item.name}`).toBe(
            needs,
          );
        }
        if (item.tag === 'seollal' || item.tag === 'chuseok' || item.name.endsWith('연휴')) {
          const base = item.name.replace(' 연휴', '');
          if (dow === 0) expect(names).toContain(`대체공휴일(${base})`);
        }
        if (item.name === '현충일' || item.name === '1월 1일') {
          expect(names).not.toContain(`대체공휴일(${item.name})`);
        }
      }
    }
  });
});

/** "[제○조 표] … / 1년 이상 3년 미만 15 / …" 줄을 (시작 개월, 끝 개월, 일수)로 읽는다 */
function parseTierLine(
  text: string,
  marker: string,
): { from: number; to: number | null; days: number }[] {
  const line = text.split('\n').find((l) => l.startsWith(marker));
  if (!line) throw new Error(`발췌본에 '${marker}' 줄이 없습니다`);
  const months = (label: string) => {
    const m = /(\d+)(년|개월)/.exec(label);
    if (!m) throw new Error(`기간을 읽지 못함: ${label}`);
    return Number(m[1]) * (m[2] === '년' ? 12 : 1);
  };
  return line
    .split(' / ')
    .slice(1)
    .map((cell) => {
      const both = /^(.+?) 이상 (.+?) 미만 (\d+)$/.exec(cell);
      if (both)
        return {
          from: months(both[1] as string),
          to: months(both[2] as string),
          days: Number(both[3]),
        };
      const under = /^(.+?) 미만 (\d+)$/.exec(cell);
      if (under) return { from: 0, to: months(under[1] as string), days: Number(under[2]) };
      const over = /^(.+?) 이상 (\d+)$/.exec(cell);
      if (over) return { from: months(over[1] as string), to: null, days: Number(over[2]) };
      throw new Error(`표 칸을 읽지 못함: ${cell}`);
    });
}

describe('법령 원문 발췌본과 대조', () => {
  /** pdftotext -layout 으로 뽑은 별표 3에서 봉급표를 다시 읽는다(열 위치 기준) */
  function parseSalarySnapshot(text: string): Record<string, number[]> {
    const rows: { step: number; cells: { end: number; value: number }[] }[] = [];
    for (const line of text.split('\n')) {
      const m = /^\s*(\d{1,2})\s+[\d,]/.exec(line);
      if (!m) continue;
      const cells: { end: number; value: number }[] = [];
      const re = /\d{1,3}(?:,\d{3})+/g;
      let match: RegExpExecArray | null;
      while ((match = re.exec(line)) !== null) {
        cells.push({
          end: match.index + match[0].length,
          value: Number(match[0].replace(/,/g, '')),
        });
      }
      rows.push({ step: Number(m[1]), cells });
    }
    const first = rows.find((r) => r.step === 1);
    if (!first || first.cells.length !== 9) throw new Error('1호봉 행(9개 직급)을 찾지 못했습니다');
    const columnEnds = first.cells.map((c) => c.end);
    const grades = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];
    const out: Record<string, number[]> = Object.fromEntries(grades.map((g) => [g, []]));
    for (const row of rows.sort((a, b) => a.step - b.step)) {
      for (const cell of row.cells) {
        let best = 0;
        columnEnds.forEach((end, i) => {
          if (Math.abs(end - cell.end) < Math.abs((columnEnds[best] as number) - cell.end))
            best = i;
        });
        expect(Math.abs((columnEnds[best] as number) - cell.end)).toBeLessThanOrEqual(2);
        const list = out[grades[best] as string] as number[];
        expect(list.length).toBe(row.step - 1);
        list.push(cell.value);
      }
    }
    return out;
  }

  // 봉급표를 자기 값으로 가진 해는 모두 원문 발췌본이 있어야 하고, 한 칸도 다르면 안 된다.
  // 새 봉급표를 넣을 때 발췌본 없이(기억이나 추정으로) 숫자만 넣는 일을 막는다.
  const withSalary = files.filter((f) => f.salary !== undefined);
  it('봉급표를 가진 해가 하나 이상 있다', () => {
    expect(withSalary.map((f) => f.year)).toContain(2026);
  });
  it.each(withSalary.map((f) => [f.year, f] as const))(
    '%i년 봉급표가 공무원보수규정 별표 3 원문과 한 칸도 다르지 않다',
    (year, file) => {
      const salary = file.salary as NonNullable<RulesFile['salary']>;
      const path = join(ROOT, 'docs/sources', String(year), 'pay-reg-table3-salary.txt');
      expect(existsSync(path), `${path} 발췌본이 있어야 한다`).toBe(true);
      const text = readFileSync(path, 'utf8');
      // 발췌본이 데이터에 적힌 개정일의 별표인지 확인한다(예: 2026-01-02 → "개정 2026. 1. 2.").
      const [y, m, d] = (salary.source.revised ?? '').split('-').map(Number);
      expect(text).toContain(`[별표 3] <개정 ${y}. ${m}. ${d}.>`);
      const parsed = parseSalarySnapshot(text);
      expect(parsed).toEqual(salary.table);
    },
  );
  it('2026년 봉급표는 258칸이다', () => {
    const count = Object.values(r2026.salary.table).reduce((n, row) => n + row.length, 0);
    expect(count).toBe(258);
  });

  const snap = (name: string) => readFileSync(join(ROOT, 'docs/sources/2026', name), 'utf8');
  it('정년·시보', () => {
    const t = snap('state-officials-act.txt');
    expect(t).toContain(
      '공무원의 정년은 다른 법률에 특별한 규정이 있는 경우를 제외하고는 60세로 한다',
    );
    expect(t).toContain(
      '1월부터 6월 사이에 있으면 6월 30일에, 7월부터 12월 사이에 있으면 12월 31일에',
    );
    expect(t).toContain('6급 이하의 공무원을 신규 채용하는 경우에는 6개월간');
    expect(t).toContain('5급 공무원');
    expect(r2026.probation.monthsByGrade).toEqual({ '5': 12, '6': 6, '7': 6, '8': 6, '9': 6 });
  });
  it('승급·지급일·승진 시 호봉', () => {
    const t = snap('pay-reg-articles.txt');
    expect(t).toContain('승급기간”이라 한다)은 1년으로 한다');
    expect(t).toContain('공무원의 호봉은 매달 1일자로 승급한다');
    expect(t).toContain('보수 지급일이 토요일이거나 공휴일이면 그 전 날 지급한다');
    expect(r2026.stepRaise).toMatchObject({ periodMonths: 12, dayOfMonth: 1 });
    const payday = snap('pay-reg-table30-payday.txt');
    for (const option of r2026.payday.options) expect(payday).toContain(`${option.day}일`);
    expect(payday).toMatch(/25일\s+그 밖의 기관 및 그 소속 기관/);
    const t28 = snap('pay-reg-table28-promotion-step.txt');
    expect(t28).toMatch(/\n\s+1\s+1\s+12\s+11\s+23\s+22/);
    expect(t28).toMatch(/\n\s+2\s+1\s+13\s+12\s+24\s+23/);
  });
  it('연가', () => {
    const t = snap('service-reg-leave.txt');
    expect(t).toContain(
      '[제15조제1항 표] 재직기간 연가 일수 / 1개월 이상 1년 미만 11 / 1년 이상 3년 미만 15 / 3년 이상 4년 미만 16 / 4년 이상 5년 미만 17 / 5년 이상 6년 미만 20 / 6년 이상 21',
    );
    expect(t).toContain(
      '[제16조제6항 표] 재직기간 미리 사용하게 할 수 있는 최대 연가 / 1년 미만 5 / 1년 이상 2년 미만 6 / 2년 이상 3년 미만 7 / 3년 이상 4년 미만 8 / 4년 이상 10',
    );
    expect(t).toContain('반일 연가 2회는 연가 1일로 계산한다');
    expect(t).toContain('누계 8시간을 연가 1일로 계산한다');
    expect(t).toContain('15일 이상은 1개월로 계산하고, 15일 미만은 산입하지 아니하며');
    expect(t).toContain('연가대상 일수는 20일을 초과할 수 없다');
    expect(t).toContain('재직기간이 5년 이상 10년 미만인 공무원: 3일');
    expect(t).toContain('재직기간이 10년 이상 20년 미만인 공무원: 5일');
    expect(t).toContain('재직기간이 20년 이상인 공무원: 7일');
    expect(t).toContain('오전 9시부터 오후 6시까지로 하며, 점심시간은 낮 12시부터 오후 1시까지');
    const d = snap('service-directive-leave-excerpt.txt');
    expect(d).toContain('재직기간은 연가사용 직전일을 기준으로 계산함');
    expect(d).toContain('반일연가 1회는 4시간으로 계산');
    expect(r2026.leave.units).toMatchObject({ hoursPerDay: 8, halfDayHours: 4 });
    // 저장 형식 검증이 쓰는 값과 같아야 한다(검증은 규정 파일에 기대지 않는다)
    expect(r2026.leave.units).toMatchObject({
      hoursPerDay: LIMITS.leaveHoursPerDay,
      halfDayHours: LIMITS.leaveHalfDayHours,
    });
    expect(r2026.leave.compensation.maxDays).toBe(20);
    expect(r2026.leave.longService.tiers.map((x) => [x.fromYears, x.days])).toEqual([
      [5, 3],
      [10, 5],
      [20, 7],
    ]);
    expect(r2026.workHours).toMatchObject({
      start: '09:00',
      end: '18:00',
      lunchStart: '12:00',
      lunchEnd: '13:00',
    });
  });
  it('승진소요최저연수·근속승진·대우공무원', () => {
    const t = snap('appointment-decree.txt');
    expect(t).toContain('가. 4급 및 5급: 3년 이상');
    expect(t).toContain('나. 6급: 2년 이상');
    expect(t).toContain('다. 7급, 8급 및 9급: 1년 이상');
    expect(t).toContain('1. 7급: 11년 이상');
    expect(t).toContain('2. 8급: 7년 이상');
    expect(t).toContain('3. 9급: 5년 6개월 이상');
    expect(t).toContain('100분의 50에 해당하는 인원 수');
    expect(t).toContain('근속승진기간에 도달하기 5일 전부터');
    const rule = snap('appointment-rule.txt');
    expect(rule).toContain('가. 5급 및 4급 : 7년 이상');
    expect(rule).toContain('나. 9급부터 6급까지 : 4년 이상');
    expect(rule).toContain('다음 월 1일에 일괄 발령');
    expect(r2026.promotion.minService.monthsByGrade).toEqual({
      '9': 12,
      '8': 12,
      '7': 12,
      '6': 24,
      '5': 36,
      '4': 36,
    });
    expect(r2026.promotion.longService.monthsByGrade).toEqual({ '9': 66, '8': 84, '7': 132 });
    expect(r2026.promotion.longService.reviewLeadDays).toBe(5);
    expect(r2026.promotion.seniorTreatment.monthsByGrade).toEqual({
      '9': 48,
      '8': 48,
      '7': 48,
      '6': 48,
      '5': 84,
      '4': 84,
    });
  });
  it('수당', () => {
    const t = snap('allowance-reg-articles.txt');
    expect(t).toContain('월봉급액의 4.1퍼센트를 대우공무원수당으로');
    expect(t).toContain('매년 1월과 7월의 보수지급일에');
    expect(t).toContain('월 16만원의 정액급식비');
    expect(t).toContain('월봉급액의 60퍼센트');
    expect(t).toContain('월봉급액의 86퍼센트 × 1/30 × 연가보상일수');
    const t2 = snap('allowance-reg-table2-diligence.txt');
    const expectRate = (label: string, pct: number) =>
      expect(t2).toMatch(new RegExp(`${label}\\s+월봉급액의 ${pct}% 해당 금액`));
    expectRate('2년 미만', 10);
    expectRate('5년 미만', 20);
    expectRate('6년 미만', 25);
    expectRate('7년 미만', 30);
    expectRate('8년 미만', 35);
    expectRate('9년 미만', 40);
    expectRate('10년 미만', 45);
    expectRate('10년 이상', 50);
    expect(r2026.allowances.diligence.tiers.map((x) => [x.underYears, x.rate])).toEqual([
      [2, 0.1],
      [5, 0.2],
      [6, 0.25],
      [7, 0.3],
      [8, 0.35],
      [9, 0.4],
      [10, 0.45],
      [null, 0.5],
    ]);
    expect(r2026.allowances.seniorTreatment.rate).toBe(0.041);
    expect(r2026.allowances.holidayBonus.rate).toBe(0.6);
    expect(r2026.leave.compensation).toMatchObject({ rate: 0.86, divisor: 30 });
    expect(r2026.allowances.meal.amount).toBe(160_000);
    const t15 = snap('allowance-reg-table15-position.txt');
    expect(t15).toMatch(/4급\(상당\)[\s\S]*?400,000원/);
    expect(t15).toMatch(/5급\(상당\)[\s\S]*?250,000원/);
    expect(t15).toMatch(/6급\(상당\)[\s\S]*?185,000원/);
    expect(t15).toMatch(/7급\(상당\)[\s\S]*?180,000원/);
    expect(t15).toMatch(/8ㆍ9급\(상당\)[\s\S]*?175,000원/);
  });
  // ── 발췌본을 읽어 데이터 값과 직접 맞춰 보는 검사(데이터만 틀리게 고치면 실패해야 한다) ──
  const won = (n: number) => n.toLocaleString('en-US');
  const squash = (text: string) => text.replace(/\s+/g, '');

  it('연가 일수·미리 쓰기 표의 구간과 일수가 발췌본과 같다', () => {
    const t = snap('service-reg-leave.txt');
    expect(
      r2026.leave.annual.tiers.map((x) => ({ from: x.fromMonths, to: x.toMonths, days: x.days })),
    ).toEqual(parseTierLine(t, '[제15조제1항 표]'));
    expect(
      r2026.leave.advance.tiers.map((x) => ({ from: x.fromMonths, to: x.toMonths, days: x.days })),
    ).toEqual(parseTierLine(t, '[제16조제6항 표]'));
    expect(r2026.leave.firstYear).toMatchObject({ minDaysForMonth: 15, rounding: 'half-up' });
    expect(t).toContain(
      '권장 연가 일수 중 미사용 연가 일수에 대해서는 제16조제5항에 따른 연가보상비를 지급하지 않을 수 있다',
    );
    expect(r2026.leave.compensation.payCondition).toBe('권장연가 등 기관 방침');
  });

  it('장기재직휴가: 구간·일수·시행일·부칙 특례가 발췌본과 같다', () => {
    const t = snap('service-reg-leave.txt');
    const tiers = r2026.leave.longService.tiers;
    for (const tier of tiers) {
      const label =
        tier.toYears === null
          ? `재직기간이 ${tier.fromYears}년 이상인 공무원: ${tier.days}일`
          : `재직기간이 ${tier.fromYears}년 이상 ${tier.toYears}년 미만인 공무원: ${tier.days}일`;
      expect(t).toContain(label);
    }
    expect(t).toContain('<신설 2025. 7. 22., 2026. 6. 23.>');
    expect(tiers.map((x) => x.effective)).toEqual(['2026-06-23', '2025-07-22', '2025-07-22']);
    // 부칙: 시행 당시 재직 N년 이상 (구간 상한) 미만이면 시행 이후 2년이 되는 날까지
    expect(t).toContain('부 칙 <대통령령 제35665호, 2025. 7. 22.>');
    expect(t).toContain('이 영 시행 당시 재직기간이 18년 이상 20년 미만인 공무원은');
    expect(t).toContain('부 칙 <대통령령 제36442호, 2026. 6. 23.>');
    expect(t).toContain('이 영 시행 당시 재직기간이 8년 이상 10년 미만인 공무원은');
    expect(t.match(/이 영 시행 이후 2년이 되는 날까지/g)).toHaveLength(2);
    expect(tiers[0]?.grace).toEqual({ fromYears: 8, until: '2028-06-23' });
    expect(tiers[1]?.grace).toEqual({ fromYears: 18, until: '2027-07-22' });
    expect(tiers[2]?.grace).toBeUndefined();
    for (const tier of tiers) {
      if (!tier.grace) continue;
      // 특례 기한 = 시행일로부터 2년
      expect(tier.grace.until).toBe(
        `${Number(tier.effective.slice(0, 4)) + 2}${tier.effective.slice(4)}`,
      );
    }
  });

  it('승진 시 호봉: 별표 28 가목의 모든 칸과 비고 1', () => {
    const t = snap('pay-reg-table28-promotion-step.txt');
    const pairs: [number, number][] = [];
    for (const line of t.split('\n')) {
      if (!/^\s+\d/.test(line)) continue;
      const nums = line.trim().split(/\s+/).map(Number);
      for (let i = 0; i + 1 < nums.length; i += 2)
        pairs.push([nums[i] as number, nums[i + 1] as number]);
    }
    expect(pairs).toHaveLength(32);
    for (const [before, after] of pairs) {
      expect(promotedStep(r2026.promotionStep, before), `승진 전 ${before}호봉`).toBe(after);
    }
    expect(t).toContain('1. 승진 후 해당 호봉이 없는 경우에는 승진 후 계급의 최고 호봉으로 한다.');
    expect(r2026.promotionStep.capAtMaxStep).toBe(true);
    // 6급 32호봉 → 5급에는 31호봉이 없으므로 최고 호봉(30)
    expect(promotedStep(r2026.promotionStep, 32, r2026.salary.table['5'].length)).toBe(30);
  });

  it('보수 지급일: 기관명까지 별표 30과 같다', () => {
    const t = squash(snap('pay-reg-table30-payday.txt'));
    for (const option of r2026.payday.options) {
      expect(t, `${option.day}일`).toContain(`${option.day}일${squash(option.orgs)}`);
    }
    expect(r2026.payday.defaultDay).toBe(25);
    expect(r2026.payday.shift).toBe('previous-day-if-saturday-or-holiday');
  });

  it('정년 구간·대우공무원 발령일·정근수당 기준이 조문과 같다', () => {
    expect(r2026.retirement.age).toBe(60);
    expect(r2026.retirement.periods).toEqual([
      { fromMonth: 1, toMonth: 6, retireMonth: 6, retireDay: 30 },
      { fromMonth: 7, toMonth: 12, retireMonth: 12, retireDay: 31 },
    ]);
    expect(snap('appointment-rule.txt')).toContain('다음 월 1일에 일괄 발령하여야 한다');
    expect(r2026.promotion.seniorTreatment.appointDayOfMonth).toBe(1);
    const a = snap('allowance-reg-articles.txt');
    expect(a).toContain(
      '전년도 7월 1일부터 12월 31일까지의 기간 중 1개월 이상 봉급이 지급된 공무원',
    );
    expect(a).toContain(
      '해당 연도 1월 1일부터 6월 30일까지의 기간 중 1개월 이상 봉급이 지급된 공무원',
    );
    expect(r2026.allowances.diligence).toMatchObject({
      payMonths: [1, 7],
      periodMonths: 6,
      minMonthsToQualify: 1,
      minDaysForMonth: 15,
    });
    expect(r2026.allowances.holidayBonus.basisTags).toEqual(['seollal', 'chuseok']);
  });

  it('정근수당 가산금이 별표 2 제2호와 같다', () => {
    const t = snap('allowance-reg-table2-diligence.txt');
    const tiers = r2026.allowances.diligenceExtra.tiers;
    tiers.forEach((tier, i) => {
      const prev = tiers[i - 1]?.underYears ?? null;
      const amount = `${won(tier.amount)}원`;
      const patterns: RegExp[] = [];
      if (tier.underYears !== null)
        patterns.push(new RegExp(`${tier.underYears}년 미만\\s+${amount}`));
      if (prev !== null) patterns.push(new RegExp(`${prev}년 이상\\s+${amount}`));
      expect(
        patterns.some((re) => re.test(t)),
        `${tier.underYears ?? '그 이상'}년 구간 ${amount}`,
      ).toBe(true);
    });
    // 5년 이상 10년 미만은 "전 공무원(군인 제외)" 칸이 한 칸(50,000원)으로 합쳐져 있다
    //(7년에서 나뉘는 것은 군인 칸뿐이다).
    expect(tiers.map((x) => [x.underYears, x.amount])).toEqual([
      [5, 30_000],
      [10, 50_000],
      [15, 60_000],
      [20, 80_000],
      [null, 100_000],
    ]);
    const extra = r2026.allowances.diligenceExtra.additional;
    expect(extra.map((x) => [x.fromYears, x.toYears])).toEqual([
      [20, 25],
      [25, null],
    ]);
    // 추가 가산금 문장은 PDF 표의 비고 칸에 여러 줄로 나뉘어 있다
    expect(t).toContain('ㆍ근무연수가 20년 이상');
    expect(t).toContain('25년 미만인 사람에게는');
    expect(t).toContain(`월 ${won(extra[0]?.amount ?? 0)}원을, 25년 이상인`);
    expect(t).toContain(`사람에게는 월 ${won(extra[1]?.amount ?? 0)}원을`);
  });

  it('직급보조비 1~9급이 별표 15와 같다', () => {
    const t = snap('allowance-reg-table15-position.txt');
    const labels: Record<string, string> = {
      '1': '1급\\(상당\\)',
      '2': '2급\\(상당\\)',
      '3': '3급\\(상당\\)',
      '4': '4급\\(상당\\)',
      '5': '5급\\(상당\\)',
      '6': '6급\\(상당\\)',
      '7': '7급\\(상당\\)',
      '8': '8ㆍ9급\\(상당\\)',
      '9': '8ㆍ9급\\(상당\\)',
    };
    for (const [grade, label] of Object.entries(labels)) {
      const m = new RegExp(`${label}[\\s\\S]*?([\\d,]+)원`).exec(t);
      expect(m, `${grade}급 칸`).not.toBeNull();
      expect(
        r2026.allowances.position.amountByGrade[grade as keyof typeof labels & string as never],
        `${grade}급 직급보조비`,
      ).toBe(Number((m?.[1] ?? '').replace(/,/g, '')));
    }
  });

  /** 달력자료 발췌본의 "이름 M월 D일" · "이름 M월D일~ M월D일" 줄을 날짜 목록으로 편다 */
  function parseCalendar(text: string, year: number): string[] {
    const out: string[] = [];
    const ymd = (m: number, d: number) =>
      `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    for (const line of text.split('\n')) {
      if (line.startsWith('#') || line.startsWith('*')) continue;
      // "**" 는 국경일이지만 (자료를 만들 당시) 공휴일이 아닌 날이다
      if (line.includes('**')) continue;
      const range = /(\d{1,2})월\s*(\d{1,2})일\s*~\s*(\d{1,2})월\s*(\d{1,2})일/.exec(line);
      if (range) {
        const [m1, d1, m2, d2] = range.slice(1).map(Number) as [number, number, number, number];
        expect(m1).toBe(m2); // 설·추석 연휴는 한 달 안에 있다
        for (let d = d1; d <= d2; d += 1) out.push(ymd(m1, d));
        continue;
      }
      const single = /(\d{1,2})월\s*(\d{1,2})일\s*\(/.exec(line);
      if (single) out.push(ymd(Number(single[1]), Number(single[2])));
    }
    return out;
  }

  it('공휴일: 규정 조문', () => {
    const act = snap('holiday-act.txt');
    expect(act).toContain('1. 「국경일에 관한 법률」에 따른 국경일');
    expect(act).toContain('5. 노동절(5월 1일)');
    const reg = snap('holiday-regulation.txt');
    expect(reg).toContain('6. 노동절(5월 1일)');
    expect(reg).toContain('이 영은 2026년 5월 1일부터 시행한다');
  });

  it('공휴일: 2027년 날짜가 달력자료와 하루도 다르지 않다', () => {
    const k27 = readFileSync(join(ROOT, 'docs/sources/2027/kasi-calendar-2027.txt'), 'utf8');
    expect(k27).toContain('설날 2월 6일~ 2월 8일');
    expect(k27).toContain('추석 9월14일~ 9월16일');
    const fromCalendar = parseCalendar(k27, 2027);
    expect(fromCalendar.length).toBeGreaterThan(15);
    const fromData = resolveRules(registry, 2027).holidays.items.map((x) => x.date);
    expect([...new Set(fromData)].sort()).toEqual([...new Set(fromCalendar)].sort());
  });

  it('공휴일: 2027년 우주항공청 발표의 휴일 총계와 일치한다', () => {
    const items = resolveRules(registry, 2027).holidays.items;
    const holidays = new Set(items.map((item) => item.date));
    expect(holidays.size).toBe(24);
    let publicDays = 0;
    let fiveDayWeekDays = 0;
    for (let date: Ymd = '2027-01-01'; date < '2028-01-01'; date = addDays(date, 1)) {
      const weekday = dayOfWeek(date);
      const publicHoliday = weekday === 0 || holidays.has(date);
      if (publicHoliday) publicDays += 1;
      if (publicHoliday || weekday === 6) fiveDayWeekDays += 1;
    }
    expect(publicDays).toBe(72);
    expect(fiveDayWeekDays).toBe(119);
  });

  it('공휴일: 2026년 날짜가 달력자료 + 그 뒤 시행된 노동절·제헌절과 같다', () => {
    const k26 = snap('kasi-calendar-2026.txt');
    expect(k26).toContain('설날 2월16일~ 2월18일');
    expect(k26).toContain('추석 9월24일~ 9월26일');
    expect(k26).toContain('전국동시지방선거 6월 3일');
    // 이 달력자료는 2024년에 만들어져, 2026년에 공휴일이 된 두 날이 빠져 있다(발췌본 머리말 참고).
    const fromCalendar = parseCalendar(k26, 2026);
    expect(k26).toContain('제헌절 ** 7월 17일');
    const added = ['2026-05-01', '2026-07-17'];
    for (const d of added) expect(fromCalendar).not.toContain(d);
    const fromData = r2026.holidays.items.map((x) => x.date);
    expect([...new Set(fromData)].sort()).toEqual([...new Set([...fromCalendar, ...added])].sort());
  });
});

// ───────────────────────── 직종 확대(#20): 별표 4·8·10·11, 직종별 규정 ─────────────────────────
describe('직종 확대 데이터(#20): 발췌본과 대조', () => {
  const snap = (name: string) => readFileSync(join(ROOT, 'docs/sources/2026', name), 'utf8');
  const squash = (text: string) => text.replace(/\s+/g, '');
  const tracks = r2026.tracks;
  const items = r2026.tracks.items;
  const pt = r2026.payTables.items;

  /**
   * pdftotext -layout 으로 뽑은 봉급표를 열 위치로 다시 읽는다(별표 3 대조와 같은 방식).
   * 1호봉 행의 칸 수로 열 끝 위치를 잡고, 이후 칸을 가장 가까운 열에 넣는다(오차 2자 이내).
   */
  function parseColumns(text: string, keys: readonly string[]): Record<string, number[]> {
    const rows: { step: number; cells: { end: number; value: number }[] }[] = [];
    for (const line of text.split('\n')) {
      const m = /^\s*(\d{1,2})\s+[\d,]/.exec(line);
      if (!m) continue;
      const cells: { end: number; value: number }[] = [];
      for (const match of line.matchAll(/\d{1,3}(?:,\d{3})+/g)) {
        cells.push({
          end: (match.index ?? 0) + match[0].length,
          value: Number(match[0].replace(/,/g, '')),
        });
      }
      rows.push({ step: Number(m[1]), cells });
    }
    const first = rows.find((r) => r.step === 1);
    if (!first || first.cells.length !== keys.length)
      throw new Error(`1호봉 행(${keys.length}개 열)을 찾지 못했습니다`);
    const ends = first.cells.map((c) => c.end);
    const out: Record<string, number[]> = Object.fromEntries(keys.map((k) => [k, []]));
    for (const row of rows.sort((a, b) => a.step - b.step)) {
      for (const cell of row.cells) {
        let best = 0;
        ends.forEach((end, i) => {
          if (Math.abs(end - cell.end) < Math.abs((ends[best] as number) - cell.end)) best = i;
        });
        expect(Math.abs((ends[best] as number) - cell.end)).toBeLessThanOrEqual(2);
        const list = out[keys[best] as string] as number[];
        expect(list.length, `${row.step}호봉 ${keys[best]}`).toBe(row.step - 1);
        list.push(cell.value);
      }
    }
    return out;
  }
  /** 별표 11: 한 줄에 (호봉, 봉급, 호봉, 봉급) 두 단 */
  function parseTwoColumn(text: string): number[] {
    const pairs: [number, number][] = [];
    for (const line of text.split('\n')) {
      const m = /^\s*(\d+)\s+([\d,]+)\s+(\d+)\s+([\d,]+)\s*$/.exec(line);
      if (!m) continue;
      pairs.push([Number(m[1]), Number((m[2] as string).replace(/,/g, ''))]);
      pairs.push([Number(m[3]), Number((m[4] as string).replace(/,/g, ''))]);
    }
    pairs.sort((a, b) => a[0] - b[0]);
    expect(pairs.map((p) => p[0])).toEqual(Array.from({ length: pairs.length }, (_, i) => i + 1));
    return pairs.map((p) => p[1]);
  }

  // 봉급표를 자기 값으로 가진 해는 모두 원문 발췌본이 있어야 하고, 한 칸도 다르면 안 된다.
  const withPayTables = files.filter((f) => f.payTables !== undefined);
  it('별표 4·8·10·11 을 가진 해가 하나 이상 있다', () => {
    expect(withPayTables.map((f) => f.year)).toContain(2026);
  });
  it.each(
    withPayTables.flatMap((f) =>
      Object.entries(f.payTables?.items ?? {}).map(([id, t]) => [f.year, id, t] as const),
    ),
  )('%i년 %s 가 원문 발췌본과 한 칸도 다르지 않다', (year, _id, table) => {
    if (!table) throw new Error('표 없음');
    const path = join(ROOT, 'docs/sources', String(year), table.source.snapshot as string);
    expect(existsSync(path), `${path} 발췌본이 있어야 한다`).toBe(true);
    const text = readFileSync(path, 'utf8');
    const [y, m, d] = (table.source.revised ?? '').split('-').map(Number);
    expect(text).toContain(`[${table.annex}] <개정 ${y}. ${m}. ${d}.>`);
    const keys = table.columns.map((c) => c.key);
    expect(Object.keys(table.table)).toEqual(keys);
    const parsed =
      keys.length === 1 ? { [keys[0] as string]: parseTwoColumn(text) } : parseColumns(text, keys);
    expect(parsed).toEqual(table.table);
  });

  it('칸 수·계급별 최고호봉', () => {
    const lengths = (id: 'table4' | 'table8' | 'table10' | 'table11') =>
      (pt[id]?.columns ?? []).map((c) => pt[id]?.table[c.key]?.length);
    const total = (id: 'table4' | 'table8' | 'table10' | 'table11') =>
      lengths(id).reduce((n: number, v) => n + (v ?? 0), 0);
    expect(lengths('table4')).toEqual([23, 25, 27, 28, 30, 32, 31, 31, 31]);
    expect(lengths('table8')).toEqual([24, 25, 27, 29, 30, 32, 31, 31, 31]);
    expect(lengths('table10')).toEqual([23, 25, 27, 28, 30, 32, 31, 31, 31, 31]);
    expect(lengths('table11')).toEqual([40]);
    expect([total('table4'), total('table8'), total('table10'), total('table11')]).toEqual([
      258, 260, 289, 40,
    ]);
  });

  it('호봉이 오를수록 많고, 100원 단위다', () => {
    for (const id of EXTRA_PAY_TABLE_IDS) {
      for (const [key, row] of Object.entries(pt[id]?.table ?? {})) {
        for (let i = 1; i < row.length; i += 1)
          expect(row[i], `${id} ${key} ${i + 1}호봉`).toBeGreaterThan(row[i - 1] as number);
        for (const v of row) expect(v % 100).toBe(0);
      }
    }
  });

  it('몇 칸을 손으로 대조: 경위 1호봉, 경감 32호봉, 교원 40호봉, 공안 7급 1호봉, 우정1급 24호봉', () => {
    expect(pt.table10?.table['경위·소방위']?.[0]).toBe(2_507_700);
    expect(pt.table10?.table['경감·소방경']?.[31]).toBe(5_372_500);
    expect(pt.table10?.table['경위·소방위']).toHaveLength(31);
    expect(pt.table11?.table['봉급']?.[39]).toBe(6_205_700);
    expect(pt.table4?.table['7']?.[0]).toBe(2_472_100);
    expect(pt.table8?.table['1']?.[23]).toBe(6_201_400);
    expect(pt.table10?.table['총경·소방정']?.[18]).toBe(5_893_300);
  });

  it('머리글: 별표 4·8 의 열 이름, 별표 10 의 경찰(윗줄)·소방(아랫줄) 계급 이름', () => {
    const headOf = (name: string, start: RegExp): [string, string] => {
      const lines = snap(name).split('\n');
      const i = lines.findIndex((l) => start.test(l));
      expect(i, `${name} 머리글`).toBeGreaterThan(0);
      return [lines[i] as string, lines[i + 1] as string];
    };
    const [a4, b4] = headOf('pay-reg-table4-public-safety.txt', /^\s*계급/);
    expect(squash(a4 + b4)).toBe(`계급${(pt.table4?.columns ?? []).map((c) => c.label).join('')}`);
    const [a8, b8] = headOf('pay-reg-table8-postal.txt', /^계급/);
    expect(squash(a8 + b8)).toBe(`계급${(pt.table8?.columns ?? []).map((c) => c.label).join('')}`);
    const [police, fire] = headOf('pay-reg-table10-police-fire.txt', /^\s*계급/);
    const keys = (pt.table10?.columns ?? []).map((c) => c.key.split('·'));
    expect(squash(police)).toBe(`계급${keys.map((k) => k[0]).join('')}`);
    expect(squash(fire)).toBe(`호봉${keys.map((k) => k[1]).join('')}`);
  });

  it('계급 사다리: 경찰·소방은 법 제3조를 뒤집은 순서, 별표 10 열과 짝이 맞는다', () => {
    const fromAct = (name: string) => {
      const lines = snap(name).split('\n');
      const i = lines.findIndex((l) => l.startsWith('제3조(계급 구분)'));
      const out: string[] = [];
      for (const line of lines.slice(i + 1)) {
        if (!line.trim()) break;
        out.push(line.replace(/\(.*$/, ''));
      }
      return out.reverse();
    };
    const police = tracks.ladders.police.ranks;
    const fire = tracks.ladders.fire.ranks;
    expect(police.map((r) => r.key)).toEqual(fromAct('police-officials-act.txt'));
    expect(fire.map((r) => r.key)).toEqual(fromAct('fire-officials-act.txt'));
    expect(police).toHaveLength(11);
    expect(fire).toHaveLength(11);
    const columns = (pt.table10?.columns ?? []).map((c) => c.key);
    for (const ladder of [police, fire]) {
      const withColumn = ladder.filter((r) => r.payColumn !== null);
      expect(withColumn.map((r) => r.payColumn).reverse()).toEqual(columns);
      const side = ladder === police ? 0 : 1;
      for (const r of withColumn) expect((r.payColumn as string).split('·')[side]).toBe(r.key);
      // 봉급표 열이 없는 맨 위 계급은 고를 수 없다
      const top = ladder[ladder.length - 1];
      expect(top?.payColumn).toBeNull();
      expect(top?.selectable).toBe(false);
      expect(ladder.filter((r) => r.selectable === false)).toHaveLength(1);
    }
  });

  it('계급 사다리: 일반직·우정·교원·외무', () => {
    const general = tracks.ladders.general.ranks;
    expect(general.map((r) => r.key)).toEqual(['9', '8', '7', '6', '5', '4', '3', '2', '1']);
    for (const r of general) expect(r.payColumn).toBe(r.key);
    const postal = tracks.ladders.postal.ranks;
    expect(postal.map((r) => r.label)).toEqual(
      [...(pt.table8?.columns ?? [])].reverse().map((c) => c.label),
    );
    expect(postal.map((r) => r.label)).toEqual(
      ['9', '8', '7', '6', '5', '4', '3', '2', '1'].map((g) => `우정${g}급`),
    );
    expect(snap('appointment-decree.txt')).toContain(
      '우정직공무원의 계급은 우정1급부터 우정9급까지로 구분하고',
    );
    expect(tracks.ladders.teacher.ranks).toEqual([
      { key: '교원', label: '교원', payColumn: '봉급', hideLabel: true },
    ]);
    // 외무: 별표 3 머리의 "N급ㆍ" 과 "M등급" 이 같은 열에 짝지어져 있다
    const lines = snap('pay-reg-table3-salary.txt').split('\n');
    const gradeLine = lines.find((l) => /4급ㆍ\s+5급ㆍ/.test(l)) ?? '';
    const tierLine = lines.find((l) => /6등급\s+5등급/.test(l)) ?? '';
    const grades = [...gradeLine.matchAll(/(\d)급ㆍ/g)].map((m) => m[1]);
    const tiers = [...tierLine.matchAll(/(\d)등급/g)].map((m) => m[1]);
    expect(grades).toEqual(['4', '5', '6', '7', '8', '9']);
    const pairs = Object.fromEntries(tiers.map((t, i) => [t, grades[i]]));
    for (const r of tracks.ladders.foreign.ranks) {
      expect(r.label).toBe(`${r.key}등급`);
      expect(r.payColumn, `${r.label}`).toBe(pairs[r.key]);
    }
    expect(snap('pay-reg-table1-classification.txt')).toContain('1등급부터 6등급까지의 외무공무원');
  });

  it('구조: 직종 목록, 봉급표 id, 사다리, 모든 payColumn 이 그 표에 있다', () => {
    expect(Object.keys(items).sort()).toEqual([...TRACK_IDS].sort());
    expect(Object.keys(r2026.payTables.items).sort()).toEqual([...EXTRA_PAY_TABLE_IDS].sort());
    const tableOf = (id: string): Record<string, number[]> =>
      id === 'table3' ? r2026.salary.table : (r2026.payTables.items[id as 'table4']?.table ?? {});
    for (const [trackId, track] of Object.entries(items) as [string, TrackRules][]) {
      for (const id of track.payTables) expect(PAY_TABLE_IDS, trackId).toContain(id);
      for (const id of Object.keys(track.byPayTable ?? {}))
        expect(track.payTables, `${trackId}.byPayTable`).toContain(id);
      for (const id of track.payTables) {
        const ladderId = (track.byPayTable?.[id]?.ladder ?? track.ladder) as LadderId | null;
        expect(ladderId, `${trackId}/${id}: 봉급표가 있으면 사다리도 있다`).toBeTruthy();
        const table = tableOf(id);
        for (const rank of tracks.ladders[ladderId as LadderId].ranks) {
          if (rank.payColumn === null) continue;
          expect(table[rank.payColumn], `${trackId}/${id}/${rank.key}`).toBeDefined();
        }
      }
      if (track.payTables.length === 0) expect(track.ladder ?? null).toBeNull();
      expect(track.payday.defaultDay).toBeGreaterThanOrEqual(1);
      // 직종의 선택지(지방 일반직 20·17일)가 있으면 그 안에, 없으면 별표 30 의 네 행 안에 있다
      expect((track.payday.options ?? r2026.payday.options).map((o) => o.day)).toContain(
        track.payday.defaultDay,
      );
    }
    expect(items.general.payTables[0]).toBe('table3');
  });

  it('안전장치: 일반직이 아닌 ready 직종은 모든 항목을 덮어쓰기나 적용 근거로 밝혀 둔다', () => {
    const ready = (Object.entries(items) as [string, TrackRules][]).filter(
      ([id, t]) => id !== 'general' && t.status === 'ready',
    );
    expect(ready.map(([id]) => id).sort()).toEqual(['fire', 'police', 'teacher']);
    for (const [id, t] of ready) {
      for (const f of FEATURE_KEYS) {
        const explicit = (t as unknown as Record<FeatureKey, unknown>)[f] !== undefined;
        const applied = t.applies?.[f] !== undefined;
        expect(explicit || applied, `${id}.${f}`).toBe(true);
        // 한 항목을 두 번 밝히지 않는다(덮어쓰기가 이긴다는 사실에 기대지 않게)
        expect(explicit && applied, `${id}.${f} 덮어쓰기와 적용 근거가 함께 있다`).toBe(false);
      }
    }
    for (const t of Object.values(items)) {
      for (const f of Object.keys(t.applies ?? {})) expect(FEATURE_KEYS).toContain(f);
    }
  });

  it('꺼진 항목은 정해진 상태와 사유를 가진다', () => {
    const offs: { status: string; reason: string }[] = [];
    const walk = (o: Record<string, unknown>) => {
      for (const f of FEATURE_KEYS) {
        const v = o[f] as object | undefined;
        if (v && !isAvailable(v)) offs.push(v as { status: string; reason: string });
      }
    };
    for (const t of Object.values(items)) {
      walk(t as unknown as Record<string, unknown>);
      for (const b of Object.values(t.byPayTable ?? {}))
        walk(b as unknown as Record<string, unknown>);
    }
    expect(offs.length).toBeGreaterThan(10);
    for (const off of offs) {
      expect(['pending', 'none', 'external']).toContain(off.status);
      expect(off.reason.length).toBeGreaterThan(5);
    }
  });

  it('정년 구간은 직종마다 1~12월을 한 번씩 덮는다', () => {
    const all: [string, RetirementRules][] = [['기본', r2026.retirement]];
    for (const [id, t] of Object.entries(items)) {
      if (t.retirement && isAvailable(t.retirement)) all.push([id, t.retirement]);
    }
    expect(all.map(([id]) => id)).toEqual([
      '기본',
      'localGeneral',
      'police',
      'coastGuard',
      'fire',
      'teacher',
    ]);
    for (const [id, r] of all) {
      const months: number[] = [];
      for (const p of r.periods) for (let m = p.fromMonth; m <= p.toMonth; m += 1) months.push(m);
      expect(
        months.sort((a, b) => a - b),
        id,
      ).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    }
  });

  /** "1. 총경: 3년 이상" · "2. 경정 및 경감: 2년 이상" 같은 줄을 계급 → 개월로 읽는다 */
  function parseRankList(text: string, after: string): Record<string, number> {
    const lines = text.split('\n');
    const i = lines.findIndex((l) => l.startsWith(after));
    expect(i, after).toBeGreaterThanOrEqual(0);
    const out: Record<string, number> = {};
    for (const line of lines.slice(i + 1)) {
      const m = /^\d\.\s*(.+?)\s*:\s*(\d+)년(?:\s*(\d+)개월)?(?: 이상)?$/.exec(line);
      if (!m) break;
      const months = Number(m[2]) * 12 + Number(m[3] ?? 0);
      for (const name of (m[1] as string).split(/,\s*|ㆍ|\s+및\s+/)) out[name.trim()] = months;
    }
    return out;
  }
  /** "1. 순경을 경장으로 근속승진임용하려는 경우: 해당 계급에서 4년 이상 근속자" */
  function parseLongService(text: string): Record<string, number> {
    const out: Record<string, number> = {};
    for (const m of text.matchAll(
      /^\d\. (\S+?)[을를] \S+? 근속승진임용(?:을 )?하려는 경우: 해당 계급에서 (\d+)년(?: (\d+)개월)? 이상 근속자$/gm,
    )) {
      out[m[1] as string] = Number(m[2]) * 12 + Number(m[3] ?? 0);
    }
    return out;
  }
  /** "치안감: 4년" 처럼 한 줄에 하나씩 적힌 계급정년 */
  function parseRankLimit(text: string, after: string): Record<string, number> {
    const lines = text.split('\n');
    const i = lines.findIndex((l) => l === after);
    expect(i, after).toBeGreaterThanOrEqual(0);
    const out: Record<string, number> = {};
    for (const line of lines.slice(i + 1)) {
      const m = /^(\S+): (\d+)년$/.exec(line);
      if (!m) break;
      out[m[1] as string] = Number(m[2]);
    }
    return out;
  }
  function avail<T extends object>(v: Avail<T> | undefined): T {
    if (!v || !isAvailable(v)) throw new Error('꺼진 항목');
    return v;
  }

  it('경찰: 정년·계급정년·승진소요·근속승진·대우공무원이 조문과 같다', () => {
    const act = snap('police-officials-act.txt');
    const rule = snap('police-promotion-rule.txt');
    const enf = snap('police-promotion-enforcement-rule.txt');
    const p = items.police;
    const ret = avail(p.retirement);
    expect(act).toContain(`1. 연령정년: ${ret.age}세`);
    expect(act).toContain(
      '그 정년이 된 날이 1월에서 6월 사이에 있으면 6월 30일에 당연퇴직하고, 7월에서 12월 사이에 있으면 12월 31일에 당연퇴직한다',
    );
    expect(ret.periods).toEqual(r2026.retirement.periods);
    expect(ret.rankLimit?.yearsByRank).toEqual(parseRankLimit(act, '2. 계급정년'));
    expect(avail(p.minService).monthsByGrade).toEqual(
      parseRankList(rule, '제5조(승진소요 최저근무연수)'),
    );
    const long = avail(p.longService);
    expect(long.monthsByGrade).toEqual(parseLongService(act));
    expect(long.monthsByGrade['경사']).toBe(78); // 6년 6개월
    expect(rule).toContain('경감으로의 근속승진임용을 위한 심사를 할 때에는');
    expect(rule).toContain('100분의 50에 해당하는 인원수');
    expect(long.quotaTo).toBe('경감');
    // 경찰에는 '기간 도달 5일 전부터 심사' 규정이 없다
    expect(rule).not.toContain('도달하기 5일 전부터');
    expect(long.reviewLeadDays).toBeNull();
    const senior = avail(p.seniorTreatment);
    const fromRule = parseRankList(enf, '제35조(대우공무원 선발을 위한 근무기간)');
    expect(fromRule).toEqual({ 총경: 84, 경정: 84, '경감 이하': 48 });
    for (const [rank, months] of Object.entries(senior.monthsByGrade)) {
      expect(months, rank).toBe(fromRule[rank] ?? fromRule['경감 이하']);
    }
    expect(Object.keys(senior.monthsByGrade)).toEqual(
      Object.keys(avail(p.minService).monthsByGrade),
    );
    expect(enf).toContain('그 다음 달 1일에 일괄하여 대우공무원으로 발령하여야 한다');
    expect(senior.appointDayOfMonth).toBe(1);
  });

  it('소방: 정년·계급정년·승진소요·근속승진(5일 전 심사)·대우공무원이 조문과 같다', () => {
    const act = snap('fire-officials-act.txt');
    const rule = snap('fire-promotion-rule.txt');
    const enf = snap('fire-promotion-enforcement-rule.txt');
    const f = items.fire;
    const ret = avail(f.retirement);
    expect(act).toContain(`1. 연령정년: ${ret.age}세`);
    expect(act).toContain(
      '1월에서 6월 사이에 있는 경우에는 6월 30일에 당연히 퇴직하고, 7월에서 12월 사이에 있는 경우에는 12월 31일에 당연히 퇴직한다',
    );
    expect(ret.periods).toEqual(r2026.retirement.periods);
    expect(ret.rankLimit?.yearsByRank).toEqual(parseRankLimit(act, '2. 계급정년'));
    expect(avail(f.minService).monthsByGrade).toEqual(
      parseRankList(rule, '제5조(승진소요최저근무연수)'),
    );
    const long = avail(f.longService);
    expect(long.monthsByGrade).toEqual(parseLongService(act));
    expect(rule).toContain('근속승진 기간에 도달하기 5일 전부터 승진심사를 할 수 있다');
    expect(long.reviewLeadDays).toBe(5);
    expect(rule).toContain('소방경으로의 근속승진임용을 위한 심사를 할 때에는');
    expect(long.quotaTo).toBe('소방경');
    const senior = avail(f.seniorTreatment);
    const fromRule = parseRankList(enf, '제36조(대우공무원 선발을 위한 근무기간)');
    expect(fromRule).toEqual({
      소방정: 84,
      소방령: 84,
      소방경: 48,
      소방위: 48,
      소방장: 48,
      소방교: 48,
      소방사: 48,
    });
    expect(senior.monthsByGrade).toEqual(fromRule);
    expect(enf).toContain('그 다음 월 1일에 일괄하여 대우공무원으로 발령하여야 한다');
    expect(f.leaveLongService).toMatchObject({ status: 'external' });
    expect(snap('fire-service-rule.txt')).toContain(
      '시ㆍ도 소속 소방공무원의 장기재직휴가에 관하여는 소속 지방자치단체의 장기재직휴가에 관한 조례를 적용한다',
    );
  });

  it('소방 문구에 경찰 문구가 섞이지 않았다', () => {
    const texts = [
      ...collectSources(items.fire).map((s) => s.note ?? ''),
      ...trackTexts(items.fire),
    ];
    for (const text of texts) {
      expect(text).not.toMatch(/경찰|제26조|임용령 제8조|재난·민원/);
    }
    // 해양경찰은 경찰공무원 승진임용 규정·경찰공무원 임용령의 적용을 확인하지 않았다
    for (const s of collectSources(items.coastGuard)) {
      for (const law of [s.law, ...(s.also ?? []).map((a) => a.law)]) {
        expect(['policePromotion', 'policePromotionRule', 'policeAppointment']).not.toContain(law);
      }
      expect(s.note ?? '').not.toMatch(/임용령 제8조|제26조/);
    }
    expect(snap('police-promotion-rule.txt')).toContain(
      '경찰공무원(해양경찰청 소속 경찰공무원은 제외한다. 이하 같다)의 승진임용은',
    );
  });

  it('해양경찰: 경찰공무원 복무규정이 적용돼 연가는 국가공무원 복무규정을 따른다(T4)', () => {
    const t = snap('police-service-rule.txt');
    expect(t).toContain(
      '제1조(목적) 이 영은 경찰공무원의 복무에 관한 사항을 규정함을 목적으로 한다.',
    );
    expect(t).toContain(
      '경찰청장 또는 해양경찰청장은 대간첩작전을 주임무로 하는 경찰공무원, 해양경찰청의 해상근무경찰공무원',
    );
    expect(t).toContain(
      '경찰공무원의 복무에 관하여 이 영에서 규정한 사항 외에는 「국가공무원 복무규정」을 적용한다.',
    );
    const c = items.coastGuard;
    for (const f of [
      'leaveAnnual',
      'leaveAdvance',
      'leaveLongService',
      'leaveCompensation',
    ] as const)
      expect(c.applies?.[f], f).toBeDefined();
    for (const f of ['minService', 'seniorTreatment', 'seniorAllowance'] as const)
      expect(c[f]).toMatchObject({ status: 'pending' });
    expect(avail(c.longService).monthsByGrade).toEqual(
      avail(items.police.longService).monthsByGrade,
    );
    expect(avail(c.longService).quotaTo).toBeNull();
  });

  it('교원: 정년 62세·퇴직일 구간, 미리 쓰기 표, 연가보상비 제외, 직급보조비는 다른 기준', () => {
    const edu = snap('education-officials-act.txt');
    const t = items.teacher;
    const ret = avail(t.retirement);
    expect(edu).toContain(`교육공무원의 정년은 ${ret.age}세로 한다`);
    expect(edu).toContain(
      '그 정년에 이른 날이 3월에서 8월 사이에 있는 경우에는 8월 31일에, 9월에서 다음 해 2월 사이에 있는 경우에는 다음 해 2월 말일에 각각 당연히 퇴직한다',
    );
    // 시보(T8): 교육공무원법에 시보 조항이 없고(비고), 제53조제5항이 국가공무원법 제29조를 빼지 않는다 → pending
    const art53 = edu.split('\n').find((l) => l.startsWith('⑤ 「국가공무원법」 제6조, 제17조'));
    expect(art53).toContain('교육공무원에게');
    expect(art53).not.toContain('제29조');
    expect(edu.split('\n')[3]).toContain('"시보"를 찾았으나 한 곳도 없었다');
    expect(t.probation).toMatchObject({ status: 'pending' });
    expect(ret.periods).toEqual([
      { fromMonth: 3, toMonth: 8, retireMonth: 8, retireDay: 31 },
      { fromMonth: 9, toMonth: 12, retireMonth: 2, retireDay: 'last', yearOffset: 1 },
      { fromMonth: 1, toMonth: 2, retireMonth: 2, retireDay: 'last' },
    ]);
    // 미리 쓰기 표(그림을 옮긴 두 단 표)
    const dir = snap('teacher-leave-directive.txt');
    const cells: { label: string; days: number }[] = [];
    for (const line of dir.split('\n')) {
      if (!/^\S.*\|\s*\d+일 \|\|/.test(line)) continue;
      for (const half of line.split('||')) {
        const [label, days] = half.split('|').map((x) => x.trim());
        cells.push({ label: label as string, days: Number((days as string).replace('일', '')) });
      }
    }
    const order = [
      '6월 미만',
      '6월 이상 1년 미만',
      '1년 이상 2년 미만',
      '2년 이상 3년 미만',
      '3년 이상 4년 미만',
      '4년 이상',
    ];
    cells.sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));
    const adv = avail(t.leaveAdvance);
    expect(adv.tiers.map((x) => ({ label: x.label, days: x.days }))).toEqual(cells);
    for (let i = 1; i < adv.tiers.length; i += 1)
      expect(adv.tiers[i]?.fromMonths).toBe(adv.tiers[i - 1]?.toMonths);
    expect(adv.tiers[0]?.fromMonths).toBe(0);
    expect(adv.tiers[adv.tiers.length - 1]?.toMonths).toBeNull();
    expect(snap('allowance-reg-articles.txt')).toContain(
      '1. 교육공무원(방학이 없는 기관에 근무하는 사람은 제외한다)',
    );
    expect(t.leaveCompensation).toMatchObject({ status: 'none' });
    expect(t.positionAllowance).toMatchObject({ status: 'external' });
    expect((t.positionAllowance as { reason: string }).reason).toContain('비고 제8호');
    expect(snap('allowance-reg-table15-full.txt')).toContain(
      '8. 위 표에서 규정되지 않은 공무원의 직급보조비는 인사혁신처장이 기획예산처장관과 협의',
    );
    expect(dir).toContain('제16조의2, 제16조의3, 제16조의4, 제19조는 적용하지 아니한다');
    expect(t.leaveScreen).toMatchObject({ savingCarryOver: false });
    expect(dir).toContain('교육정보시스템(나이스)');
    expect(t.payday.defaultDay).toBe(17);
    for (const f of [
      'promotionStep',
      'minService',
      'longService',
      'seniorTreatment',
      'seniorAllowance',
    ] as const)
      expect(t[f]).toMatchObject({ status: 'none' });
  });

  it('직급보조비: 경찰·소방 금액이 별표 15 의 경찰ㆍ소방공무원 열과 같다', () => {
    // 본표 행(금액이 줄 끝에 있는 줄부터 다음 금액 줄 전까지)을 나눈다
    const lines = snap('allowance-reg-table15-full.txt').split('\n');
    const end = lines.findIndex((l) => l.trim() === '비고');
    const blocks: { amount: number; lines: string[] }[] = [];
    for (const line of lines.slice(0, end)) {
      const m = /([\d,]+)원\s*$/.exec(line);
      if (m) blocks.push({ amount: Number((m[1] as string).replace(/,/g, '')), lines: [] });
      blocks[blocks.length - 1]?.lines.push(line);
    }
    // 경찰ㆍ소방 열(글자 위치 33~41 안팎)만 이어 붙인다. 칸 안의 줄바꿈으로 이름이 둘로 나뉜다.
    const column = (b: { lines: string[] }, to: number) =>
      b.lines.map((l) => l.slice(33, to).replace(/\s+/g, '')).join('');
    const police = items.police.positionAllowance as { amountByGrade: Record<string, number> };
    const fire = items.fire.positionAllowance as { amountByGrade: Record<string, number> };
    for (const [rank, amount] of Object.entries(police.amountByGrade)) {
      const block = blocks.find((b) => b.lines.some((l) => l.includes(rank)));
      expect(block?.amount, rank).toBe(amount);
    }
    // 소방 계급은 같은 칸(별표 10 열 짝)의 경찰 계급과 같은 행에 적혀 있다
    const pairOf = (fireKey: string): string => {
      const i = tracks.ladders.fire.ranks.findIndex((r) => r.key === fireKey);
      return tracks.ladders.police.ranks[i]?.key as string;
    };
    expect(pairOf('소방총감')).toBe('치안총감');
    expect(pairOf('소방장')).toBe('경사');
    for (const [rank, amount] of Object.entries(fire.amountByGrade)) {
      const block = blocks.find((b) => b.lines.some((l) => l.includes(pairOf(rank))));
      expect(
        column(block ?? { lines: [] }, 41) + column(block ?? { lines: [] }, 42),
        rank,
      ).toContain(rank);
      expect(block?.amount, rank).toBe(amount);
    }
    // 같은 칸의 경찰·소방 계급은 같은 금액(별표 10 열 짝)
    for (const r of tracks.ladders.police.ranks) {
      const pair = tracks.ladders.fire.ranks.find(
        (f) => f.payColumn !== null && f.payColumn === r.payColumn,
      );
      if (pair) expect(fire.amountByGrade[pair.key]).toBe(police.amountByGrade[r.key]);
    }
    expect(fire.amountByGrade['소방총감']).toBe(police.amountByGrade['치안총감']);
    expect(snap('allowance-reg-table15-full.txt')).toContain('경찰공무원 중 치안총감과 소방');
    expect(items.coastGuard.positionAllowance).toEqual(items.police.positionAllowance);
  });

  it('우정직: 승진소요·대우공무원·상당 계급(T5)·직급보조비', () => {
    const t8 = items.general.byPayTable?.table8;
    const dec = snap('appointment-decree.txt');
    expect(t8?.ladder).toBe('postal');
    expect(dec).toContain('가. 우정2급: 3년 이상');
    expect(dec).toContain('나. 우정3급, 우정4급, 우정5급 및 우정6급: 1년 6개월 이상');
    expect(dec).toContain('다. 우정7급, 우정8급 및 우정9급: 1년 이상');
    expect(avail(t8?.minService)).toMatchObject({
      monthsByGrade: { '2': 36, '3': 18, '4': 18, '5': 18, '6': 18, '7': 12, '8': 12, '9': 12 },
    });
    expect(Object.keys(avail(t8?.minService).monthsByGrade)).toHaveLength(8);
    expect(snap('appointment-rule.txt')).toContain(
      '2. 우정직공무원 우정9급부터 우정2급까지 : 4년 이상',
    );
    expect(avail(t8?.seniorTreatment).monthsByGrade).toEqual(
      Object.fromEntries(['9', '8', '7', '6', '5', '4', '3', '2'].map((g) => [g, 48])),
    );
    // 공무원임용령 제3조제5항: 우정1·2급 → 5급, 우정3~6급 → 6급, 우정7·8·9급 → 7·8·9급
    expect(dec).toContain(
      '⑤ 우정1급 및 우정2급은 일반직 5급에, 우정3급ㆍ우정4급ㆍ우정5급 및 우정6급은 일반직 6급에, 우정7급은 일반직 7급에, 우정8급은 일반직 8급에, 우정9급은 일반직 9급에 각각 상당한다.',
    );
    const equiv: Record<string, string> = {
      '1': '5',
      '2': '5',
      '3': '6',
      '4': '6',
      '5': '6',
      '6': '6',
      '7': '7',
      '8': '8',
      '9': '9',
    };
    const pos = avail(t8?.positionAllowance);
    for (const [g, e] of Object.entries(equiv)) {
      expect(pos.amountByGrade[g], `우정${g}급`).toBe(r2026.allowances.position.amountByGrade[e]);
    }
    expect(t8?.longService).toMatchObject({ status: 'pending' });
    expect(t8?.probation).toMatchObject({ status: 'pending' });
    expect(items.general.byPayTable?.table4).toEqual({});
  });

  it('일반직 근속승진의 인원 제한 목표 직급이 데이터에 있다', () => {
    expect(r2026.promotion.longService.quotaTo).toBe('6');
    expect(r2026.promotion.longService.quotaNote).toContain('6급');
  });
});

describe('생애 봉급(#30): 발췌본과 대조(U20)', () => {
  const snap = (name: string) => readFileSync(join(ROOT, 'docs/sources/2026', name), 'utf8');

  it('퇴직하는 달의 봉급·근속가봉: 공무원보수규정 제4조·제24조·제30조의2', () => {
    const text = snap('pay-reg-articles-separation.txt');
    for (const phrase of [
      '5년 이상 근속한 공무원이 월 중에 15일 이상을 근무한 후 면직되는 경우',
      '탄핵, 파면 또는 해임에 의하여 면직되는 경우',
      '그 달의 보수를 그 달의 일수로 나누어 계산',
      '근속가봉을 가산할 수 있다',
      '별표 11의 봉급표를 적용받는 공무원',
      '8만1000원',
      '10회를 초과하지 못한다',
    ])
      expect(text, phrase).toContain(phrase);
  });

  it('새 발췌본은 머리말 4줄(제목·출처·조회·비고) 형식이다', () => {
    for (const name of [
      'pay-reg-articles-separation.txt',
      'appointment-decree-art2-definition.txt',
    ]) {
      const head = snap(name).split('\n').slice(0, 5);
      expect(head[0], name).toMatch(/^# /);
      expect(head[1], name).toMatch(/^# 출처: .+\[시행 \d{4}\. \d{1,2}\. \d{1,2}\.\] \[.+제\d+호/);
      expect(head[2], name).toMatch(/^# 조회: \d{4}-\d{2}-\d{2}, 국가법령정보센터/);
      expect(head[3], name).toMatch(/^# 비고: /);
      expect(head[4], name).toBe('');
    }
    // 같은 판본(시행일·공포번호)을 본 것이다
    const laws = r2026.laws;
    expect(snap('pay-reg-articles-separation.txt').split('\n')[1]).toContain(
      laws.pay?.promulgation,
    );
    expect(snap('appointment-decree-art2-definition.txt').split('\n')[1]).toContain(
      laws.appointment?.promulgation,
    );
  });

  it('근속가봉: 금액·횟수가 제30조의2제2항과 같고, 금액이 원문에 있는 봉급표(별표 11)에만 있다', () => {
    const text = snap('pay-reg-articles-separation.txt');
    const line = text.split('\n').find((l) => l.startsWith('② 유치원')) ?? '';
    const m = /별표 11의 봉급표를 적용받는 공무원을 말한다\)에게는 (\d+)만(\d+)원을/.exec(line);
    const count = /가산하는 횟수는 (\d+)회를 초과하지 못한다/.exec(line);
    const addOn = r2026.payTables.items.table11?.longServiceAddOn;
    expect(addOn?.amount).toBe(Number(m?.[1]) * 10_000 + Number(m?.[2]));
    expect(addOn?.amount).toBe(81_000);
    expect(addOn?.maxCount).toBe(Number(count?.[1]));
    expect(addOn?.source).toMatchObject({
      law: 'pay',
      article: '제30조의2제1항·제2항',
      snapshot: 'pay-reg-articles-separation.txt',
    });
    // 제2항의 마지막 개정일
    const revised = [...line.matchAll(/(\d{4})\. (\d{1,2})\. (\d{1,2})\./g)].at(-1);
    expect(addOn?.source.revised).toBe(
      `${revised?.[1]}-${String(revised?.[2]).padStart(2, '0')}-${String(revised?.[3]).padStart(2, '0')}`,
    );
    for (const id of EXTRA_PAY_TABLE_IDS) {
      if (id !== 'table11') expect(r2026.payTables.items[id]?.longServiceAddOn).toBeUndefined();
    }
    // 표 단위로 합치므로, 별표 11 을 자기 값으로 가진 해는 근속가봉도 함께 넣어야 한다(빠뜨리면 안내가 사라진다)
    for (const file of files) {
      const own = file.payTables?.items.table11;
      if (own) expect(own.longServiceAddOn, `${file.year}.json table11`).toBeDefined();
    }
    // 봉급표 숫자는 그대로다(40칸)
    expect(r2026.payTables.items.table11?.table['봉급']).toHaveLength(40);
  });

  it('정근수당 횟수의 근거: 공무원수당 등에 관한 규정 제7조', () => {
    const text = snap('allowance-reg-articles.txt');
    for (const phrase of [
      '1월 1일 현재 공무원의 신분을 보유하고 봉급이 지급되는 사람',
      '7월 1일 현재 공무원의 신분을 보유하고 봉급이 지급되는 사람',
      '을 받은 공무원에게는 지급하지 아니하며',
    ])
      expect(text, phrase).toContain(phrase);
    expect(r2026.allowances.diligence.payMonths).toEqual([1, 7]);
  });

  it("계급정년 뒤 안내가 '승진해야'라고 쓰지 않는 근거: 계급정년은 연장될 수 있다", () => {
    expect(snap('police-officials-act.txt')).toContain('계급정년을 연장할 수 있다');
    expect(snap('fire-officials-act.txt')).toContain('계급정년을 연장할 수 있다');
    // 화면은 규정 데이터의 설명을 그대로 보인다: 계급정년이 있는 직종마다 비어 있지 않고 두 낱말을 담고 있다
    let n = 0;
    for (const [id, track] of Object.entries(r2026.tracks.items)) {
      const ret = track.retirement;
      if (!ret || !isAvailable(ret) || !ret.rankLimit) continue;
      n += 1;
      const note = ret.rankLimit.source.note ?? '';
      expect(note, id).toContain('연장');
      expect(note, id).toContain('계급정년에 이르는 날');
    }
    expect(n).toBeGreaterThanOrEqual(3);
  });

  it('정년퇴직일은 모두 달의 말일이다(끝나는 날까지 봉급을 세는 전제)', () => {
    const all: RetirementRules[] = [r2026.retirement];
    for (const track of Object.values(r2026.tracks.items)) {
      if (track.retirement && isAvailable(track.retirement)) all.push(track.retirement);
    }
    for (const rules of all) {
      for (const p of rules.periods) {
        const last = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][p.retireMonth - 1];
        expect(p.retireDay === 'last' || p.retireDay === last, JSON.stringify(p)).toBe(true);
      }
    }
  });
});

// ───────────────────────── 지방 일반직(#31): 지방공무원 규정 발췌본과 대조 ─────────────────────────
describe('지방 일반직(#31): 지방 발췌본과 대조', () => {
  const snap = (name: string) => readFileSync(join(ROOT, 'docs/sources/2026', name), 'utf8');
  /** 머리말(# 줄)을 뺀 원문 본문 — 머리말의 비고(예: "반일"을 찾지 못했다)가 본문 검사에 걸리지 않게 */
  const body = (name: string) =>
    snap(name)
      .split('\n')
      .filter((l) => !l.startsWith('#'))
      .join('\n');
  const squash = (text: string) => text.replace(/\s+/g, '');
  const won = (n: number) => n.toLocaleString('en-US');
  const lg = r2026.tracks.items.localGeneral;
  function avail<T extends object>(v: Avail<T> | undefined): T {
    if (!v || !isAvailable(v)) throw new Error('꺼진 항목');
    return v;
  }
  const FILES = [
    'local-officials-act.txt',
    'local-appointment-decree.txt',
    'local-appointment-decree-table1-grades.txt',
    'local-pay-reg-articles.txt',
    'local-pay-reg-table9-promotion-step.txt',
    'local-service-reg-leave.txt',
    'local-allowance-reg-articles.txt',
    'local-allowance-reg-table2-diligence.txt',
    'local-allowance-reg-table14-position.txt',
    'local-holiday-regulation.txt',
  ];

  it('발췌본 10개는 머리말 4줄(제목·출처·조회·비고) 형식이다', () => {
    for (const name of FILES) {
      const head = snap(name).split('\n').slice(0, 4);
      expect(head[0], name).toMatch(/^# \S/);
      expect(head[1], name).toMatch(/^# 출처: /);
      expect(head[2], name).toMatch(/^# 조회: 2026-11-27, 국가법령정보센터/);
      expect(head[3], name).toMatch(/^# 비고: /);
    }
  });

  it('봉급: 제4조제3항이 공무원보수규정 별표 3 을 준용한다 → 별표 3 하나, 일반직 사다리', () => {
    expect(body('local-pay-reg-articles.txt')).toContain(
      '일반직공무원과 일반직공무원의 계급에 준하여 임용하는 별정직공무원의 봉급월액은 「공무원보수규정」 [별표 3]을 준용한다',
    );
    expect(lg.payTables).toEqual(['table3']);
    expect(lg.ladder).toBe('general');
    expect(lg.source?.article).toBe('제4조제3항');
  });

  it('정기승급(제12조)과 승진 시 호봉(별표 9 가목 32쌍·비고 1)', () => {
    const t = body('local-pay-reg-articles.txt');
    expect(t).toContain('승급기간”이라 한다)은 1년으로 한다');
    expect(t).toContain('공무원의 호봉은 매달 1일자로 승급한다');
    expect(avail(lg.stepRaise)).toMatchObject({ periodMonths: 12, dayOfMonth: 1 });
    const t9 = snap('local-pay-reg-table9-promotion-step.txt');
    const section = t9.slice(
      t9.indexOf('가. 일반직 및 별정직공무원'),
      t9.indexOf('나. 지방전문경력관'),
    );
    const pairs: [number, number][] = [];
    for (const line of section.split('\n')) {
      if (!/^\s+\d/.test(line)) continue;
      const nums = line.trim().split(/\s+/).map(Number);
      for (let i = 0; i + 1 < nums.length; i += 2)
        pairs.push([nums[i] as number, nums[i + 1] as number]);
    }
    expect(pairs).toHaveLength(32);
    const rule = avail(lg.promotionStep);
    for (const [before, after] of pairs)
      expect(promotedStep(rule, before), `승진 전 ${before}호봉`).toBe(after);
    expect(t9).toContain('1. 승진 후 해당 호봉이 없는 경우에는 승진 후 계급의 최고호봉으로 한다.');
    expect(rule.capAtMaxStep).toBe(true);
    expect(t9).toContain('[별표 9] <개정 2020. 3. 10.>');
    expect(rule.source.revised).toBe('2020-03-10');
  });

  it('보수 지급일(제19조): 매월 20일, 교육감 임용권은 별표 30 교육부 지급일, 토요일·공휴일이면 전날', () => {
    const t = body('local-pay-reg-articles.txt');
    expect(t).toContain('보수의 지급일은 매월 20일로 하며');
    expect(t).toContain(
      '교육감이 임용권을 가지는 공무원의 보수지급일은 「공무원보수규정」 별표 30에서 정한 교육부 및 그 소속기관의 보수지급일로 한다',
    );
    expect(t).toContain('보수지급일이 토요일 또는 공휴일인 때에는 그 전일에 지급한다');
    expect(lg.payday.defaultDay).toBe(20);
    const options = lg.payday.options ?? [];
    expect(options.map((o) => o.day)).toEqual([20, 17]);
    // 17 은 손으로 적은 값이 아니라 국가 별표 30 의 교육부 행과 같아야 한다
    const edu = r2026.payday.options.find((o) =>
      squash(o.orgs).startsWith(squash('교육부 및 그 소속 기관')),
    );
    expect(options[1]?.day).toBe(edu?.day);
    expect(r2026.payday.shift).toBe('previous-day-if-saturday-or-holiday');
    expect(lg.payday.source?.law).toBe('localPay');
  });

  it('봉급 계산의 근거(제21조①·제23조①1호), 근무시간(복무규정 제2조)·정액급식비(수당규정 제18조)의 지방 근거', () => {
    const t = body('local-pay-reg-articles.txt');
    expect(t).toContain('발령일을 기준으로 그 월액을 일할계산하여 지급한다');
    expect(t).toContain(
      '1. 5년 이상 근속한 공무원이 월 중에 15일 이상을 근무한 후 면직되는 경우. 다만, 금고 이상의 형을 받거나 파면 또는 해임에 의하여 면직되는 경우는 제외한다.',
    );
    expect(lg.payCalc?.prorate).toMatchObject({ law: 'localPay', article: '제21조제1항' });
    expect(lg.payCalc?.leaving).toMatchObject({ law: 'localPay', article: '제23조제1항제1호' });
    // 국가 기본 구역: 공무원보수규정 제22조①·제24조①1호
    expect(r2026.salary.calc.prorate).toMatchObject({ law: 'pay', article: '제22조제1항' });
    expect(r2026.salary.calc.leaving).toMatchObject({ law: 'pay', article: '제24조제1항제1호' });
    expect(snap('pay-reg-articles-separation.txt')).toContain(
      '1. 5년 이상 근속한 공무원이 월 중에 15일 이상을 근무한 후 면직되는 경우.',
    );
    const sv = body('local-service-reg-leave.txt');
    expect(sv).toContain('공무원의 1주간 근무시간은 점심시간을 제외하고 40시간으로 하며');
    expect(sv).toContain(
      '공무원의 1일 근무시간은 9시부터 18시까지로 하며, 점심시간은 12시부터 13시까지로 한다',
    );
    expect(lg.workHoursSource).toMatchObject({ law: 'localService', article: '제2조제1항·제2항' });
    expect(body('local-allowance-reg-articles.txt')).toContain('월 16만원의 정액급식비');
    expect(lg.mealSource).toMatchObject({ law: 'localAllowance', article: '제18조' });
  });

  it('정년(지방공무원법 제66조)·시보(제28조)', () => {
    const t = body('local-officials-act.txt');
    expect(t).toContain(
      '공무원의 정년은 다른 법률에 특별한 규정이 있는 경우를 제외하고는 60세로 한다',
    );
    expect(t).toContain(
      '그 정년에 이른 날이 1월에서 6월 사이에 있으면 6월 30일에, 7월에서 12월 사이에 있으면 12월 31일에 각각 당연히 퇴직한다',
    );
    const ret = avail(lg.retirement);
    expect(ret.age).toBe(60);
    expect(ret.periods).toEqual([
      { fromMonth: 1, toMonth: 6, retireMonth: 6, retireDay: 30 },
      { fromMonth: 7, toMonth: 12, retireMonth: 12, retireDay: 31 },
    ]);
    expect(ret.rankLimit).toBeUndefined();
    expect(t).toContain('5급 공무원');
    expect(t).toContain('신규임용하는 경우에는 1년, 6급 이하 공무원');
    expect(t).toContain('신규임용하는 경우에는 6개월간 시보로 임용하고');
    expect(avail(lg.probation).monthsByGrade).toEqual({ '5': 12, '6': 6, '7': 6, '8': 6, '9': 6 });
  });

  it('승진소요 최저연수(제33조①)·근속승진(제33조의2: 기간·직렬별 50%·심사 시작일 없음)·대우공무원(장관이 정함)', () => {
    const t = body('local-appointment-decree.txt');
    // "4. 7급, 8급 및 9급: 1년 이상" 같은 줄을 급 → 개월로 읽는다(3급 이상은 데이터에 칸이 없다 — 국가와 같다)
    const minService: Record<string, number> = {};
    const art33 = t.slice(t.indexOf('제33조(승진소요 최저연수)'), t.indexOf('제33조의2'));
    for (const m of art33.matchAll(/^\d\. ([\d급, 및]+): (\d+)년 이상$/gm)) {
      for (const g of (m[1] as string).match(/\d/g) ?? []) minService[g] = Number(m[2]) * 12;
    }
    const ms = avail(lg.minService).monthsByGrade;
    for (const [g, months] of Object.entries(ms)) expect(months, `${g}급`).toBe(minService[g]);
    expect(Object.keys(ms).sort()).toEqual(['4', '5', '6', '7', '8', '9']);
    const longOf: Record<string, number> = {};
    for (const m of t
      .slice(t.indexOf('제33조의2'))
      .matchAll(/^\d\. (\d)급: (\d+)년(?: (\d+)개월)? 이상$/gm))
      longOf[m[1] as string] = Number(m[2]) * 12 + Number(m[3] ?? 0);
    expect(longOf).toEqual({ '7': 132, '8': 84, '9': 66 });
    const long = avail(lg.longService);
    expect(long.monthsByGrade).toEqual(longOf);
    expect(long.monthsByGrade['9']).toBe(66); // 5년 6개월
    expect(t).toContain('6급 공무원으로의 근속승진 임용을 위한 심의를 할 때에는');
    expect(t).toContain('직렬별 인원의 100분의 50에 해당하는 인원 수');
    expect(long.quotaTo).toBe('6');
    expect(long.quotaNote).toContain('직렬별 인원의 50%');
    // 상한의 단서(제6항 단서): 제4항제3호(재난 및 안전관리)·제4호(민원) 후보자는 넘어 임용할 수 있다
    expect(t).toContain(
      '다만, 제4항제3호 또는 제4호에 해당하는 근속승진 후보자의 경우에는 이를 초과하여 근속승진 임용을 할 수 있다',
    );
    expect(t).toContain('3. 제32조제2항제5호에 따른 재난 및 안전관리 업무');
    expect(t).toContain('4. 제32조제2항제5호의2에 따른 민원 업무');
    expect(long.quotaNote).toContain('(재난·민원 경력자 제외)');
    expect(t).toContain('승진후보자 명부에 올라 있어야 하며');
    expect(long.rosterName).toBe('승진후보자 명부');
    // 국가 공무원임용령 제35조의5⑦('도달하기 5일 전부터')에 해당하는 조항이 없다 → 심사 시작일을 보이지 않는다
    expect(t).not.toContain('도달하기');
    expect(long.reviewLeadDays).toBeNull();
    expect(t).toContain(
      '대우공무원과 제2항에 따른 필수실무요원을 선발ㆍ지정하는 데 필요한 사항은 교육부장관 또는 행정안전부장관이 정한다',
    );
    expect(lg.seniorTreatment).toMatchObject({ status: 'pending' });
  });

  it('연가 일수·미리 쓰기 표(대체 텍스트)와 연도 중 임용 계산식(제7조의2②)', () => {
    const t = body('local-service-reg-leave.txt');
    const annual = avail(lg.leaveAnnual);
    expect(annual.tiers.map((x) => ({ from: x.fromMonths, to: x.toMonths, days: x.days }))).toEqual(
      parseTierLine(t, '[제7조제1항 표]'),
    );
    const line = t.split('\n').find((l) => l.startsWith('[제7조제1항 표]')) ?? '';
    for (const tier of annual.tiers) expect(line).toContain(`${tier.label} ${tier.days}`);
    expect(
      avail(lg.leaveAdvance).tiers.map((x) => ({
        from: x.fromMonths,
        to: x.toMonths,
        days: x.days,
      })),
    ).toEqual(parseTierLine(t, '[제7조의3 표]'));
    expect(t).toContain('15일 이상은 1개월로 계산하고, 15일 미만은 산입하지 않으며');
    expect(t).toContain('소수점 이하의 일수는 반올림한다');
    // 연도 중 신규임용·퇴직(제7조의2제3항제2호)도 이 계산식을 쓴다. 지방 근거로 따로 적고 숫자는 국가와 같다(아래 '같은 값 감시')
    expect(t).toContain('연도 중 신규임용되거나 퇴직하는 경우');
    expect(lg.leaveFirstYear).toMatchObject({ minDaysForMonth: 15, rounding: 'half-up' });
    expect(lg.leaveFirstYear?.source).toMatchObject({
      law: 'localService',
      snapshot: 'local-service-reg-leave.txt',
    });
    expect(lg.leaveFirstYear?.source.article).toContain('제7조의2제2항');
  });

  it('연가 재직기간의 기준일은 원문에 없다 → 연초 재직기간으로 센다(year-start)', () => {
    const t = body('local-service-reg-leave.txt');
    expect(t).toContain(
      '제1항에서 “재직기간”이란 「공무원연금법」 제25조제1항부터 제3항까지의 규정에 따르되',
    );
    // 국가는 예규의 "연가사용 직전일" 기준. 지방 규정에는 그 기준이 없다 — 원문이 바뀌면 이 테스트가 다시 보게 한다
    expect(t).not.toMatch(/직전일|사용하기 전날/);
    expect(avail(lg.leaveAnnual).tenureBasis).toBe('year-start');
    expect(r2026.leave.annual.tenureBasis).toBe('day-before-use');
  });

  it('연가 단위: 누계 8시간 = 연가 1일은 원문, 반일 연가 조문은 없다 → 반일 단위는 비워 둔다', () => {
    const t = body('local-service-reg-leave.txt');
    expect(t).toContain(
      '질병이나 부상 외의 사유로 인한 지각ㆍ조퇴 및 외출은 누계 8시간을 연가 1일로 계산한다',
    );
    expect(t).toContain('8시간 미만의 연가 잔여분');
    // 원문에 반일 연가 조문이 생기면 이 테스트가 실패해 다시 확인하게 한다
    expect(t).not.toContain('반일');
    expect(t).not.toContain('4시간');
    expect(lg.leaveUnits).toMatchObject({ hoursPerDay: 8, halfDayHours: null });
    expect(lg.leaveUnits?.hoursPerDay).toBe(r2026.leave.units.hoursPerDay);
  });

  it('연가보상비(수당규정 제18조의5·복무규정 제7조④), 연가 저축(제7조의10), 장기재직휴가(조문 없음 → 조례)', () => {
    const a = body('local-allowance-reg-articles.txt');
    expect(a).toContain('월봉급액의 86퍼센트 × 1/30 × 연가보상일수');
    expect(a).toContain(
      '소속 지방자치단체의 조례가 정하는 바에 의하여 예산의 범위안에서 연가보상비를 지급한다',
    );
    const sv = body('local-service-reg-leave.txt');
    expect(sv).toContain('연가보상비를 지급할 수 있는 연가대상일수는 20일을 초과할 수 없으며');
    expect(avail(lg.leaveCompensation)).toMatchObject({ rate: 0.86, divisor: 30, maxDays: 20 });
    // 화면 문장('보상 일수와 지급 여부는 ○○에 따라 달라요')의 지급 조건: 지방은 조례·예산(국가의 '권장연가'가 아니다)
    expect(avail(lg.leaveCompensation).payCondition).toContain('조례와 예산');
    expect(avail(lg.leaveCompensation).payCondition).not.toContain('권장');
    expect(sv).toContain('그 해의 마지막 날을 기준으로 이월ㆍ저축하여 사용할 수 있다');
    expect(lg.leaveScreen?.savingCarryOver).toBe(true);
    expect(sv).not.toContain('장기재직');
    expect(sv).toContain(
      '이 영에서 정하지 아니하는 사항은 지방자치단체의 조례로 정하는 바에 따른다',
    );
    expect(lg.leaveLongService).toMatchObject({ status: 'external' });
  });

  it('수당: 정근수당 지급률·지급 달·가산금(별표 2), 명절휴가비, 대우공무원수당, 정액급식비', () => {
    const t2 = snap('local-allowance-reg-table2-diligence.txt');
    const dil = avail(lg.diligence);
    for (const tier of dil.diligence.tiers) {
      const label = tier.underYears === null ? '10년 이상' : `${tier.underYears}년 미만`;
      expect(t2, label).toMatch(
        new RegExp(`${label} 월봉급액의 ${Math.round(tier.rate * 100)}% 해당 금액`),
      );
    }
    expect(dil.diligence.tiers).toHaveLength(8);
    const extra = dil.extra.tiers;
    extra.forEach((tier, i) => {
      const prev = extra[i - 1]?.underYears ?? null;
      const amount = `${won(tier.amount)}원`;
      const patterns: RegExp[] = [];
      if (tier.underYears !== null)
        patterns.push(new RegExp(`${tier.underYears}년 미만\\s+${amount}`));
      if (prev !== null) patterns.push(new RegExp(`${prev}년 이상\\s+${amount}`));
      expect(
        patterns.some((re) => re.test(t2)),
        `${tier.underYears ?? '그 이상'}년 구간 ${amount}`,
      ).toBe(true);
    });
    expect(t2).toContain(`월 ${won(dil.extra.additional[0]?.amount ?? 0)}원을, 25년 이상인`);
    expect(t2).toContain(`${won(dil.extra.additional[1]?.amount ?? 0)}원을 가산하여 지급한다`);
    expect(t2).toContain('<개정 2025. 1. 3.>');
    const a = body('local-allowance-reg-articles.txt');
    expect(a).toContain('매년 1월과 7월의 보수지급일에');
    expect(a).toContain('1월 이상 봉급이 지급된 공무원');
    expect(a).toContain('15일 이상은 1월로 계산하고 15일 미만은 계산하지 아니한다');
    expect(dil.diligence).toMatchObject({
      payMonths: [1, 7],
      periodMonths: 6,
      minMonthsToQualify: 1,
      minDaysForMonth: 15,
    });
    expect(a).toContain('지급기준일 현재 월봉급액의 60퍼센트');
    expect(avail(lg.holidayBonus).rate).toBe(0.6);
    expect(a).toContain('당해 공무원 월봉급액의 4.1퍼센트를 대우공무원수당으로');
    expect(avail(lg.seniorAllowance).rate).toBe(0.041);
    // 정액급식비는 직종 항목이 아니다(기본 구역 값을 쓴다) — 지방도 월 16만원
    expect(a).toContain('월 16만원의 정액급식비');
    expect(r2026.allowances.meal.amount).toBe(160_000);
  });

  it('직급보조비 1~9급이 별표 14 와 같다(4급 부단체장 행은 넣지 않는다)', () => {
    const t = snap('local-allowance-reg-table14-position.txt').split('\n비고')[0] ?? '';
    const lines = t.split('\n');
    /**
     * 그 구분 칸이 시작하는 줄과 바로 앞 줄(병합 칸의 금액은 앞 줄에 나온다)에서 금액을 찾는다.
     * 1~3급 칸은 "부단체장이 N급(상당)인 시ㆍ군ㆍ구의 단체장, N급(상당), …"으로 두 줄에 걸쳐 있다
     */
    const amountOf = (label: string): number | null => {
      const i = lines.findIndex((l) => l.trimStart().startsWith(label));
      if (i < 0) return null;
      for (const line of [lines[i] ?? '', lines[i - 1] ?? '']) {
        const m = /([\d,]{7,})원\s*$/.exec(line);
        if (m) return Number((m[1] as string).replace(/,/g, ''));
      }
      return null;
    };
    const labels: Record<string, string> = {
      '1': '장, 1급(상당)',
      '2': '장, 2급(상당)',
      '3': '장, 3급(상당)',
      '4': '4급(부단체장 제외, 상당)',
      '5': '5급(상당)',
      '6': '6급(상당)',
      '7': '7급(상당)',
      '8': '8ㆍ9급(상당)',
      '9': '8ㆍ9급(상당)',
    };
    const pos = avail(lg.positionAllowance);
    for (const [grade, label] of Object.entries(labels))
      expect(pos.amountByGrade[grade], `${grade}급`).toBe(amountOf(label));
    expect(amountOf('4급 부단체장')).toBe(450_000);
    expect(Object.values(pos.amountByGrade)).not.toContain(450_000);
    expect(snap('local-allowance-reg-table14-position.txt')).toContain(
      '[별표 14] <개정 2026. 6. 23.>',
    );
  });

  it('초임호봉은 지방 보수규정 자체 별표 1 로 정한다(별표 본문은 대조하지 않았다 — #34 의 항목은 지방에서 준비 중)', () => {
    const t = body('local-pay-reg-articles.txt');
    expect(t).toContain('공무원의 초임호봉은 별표 1에 따라 획정한다');
    expect(t).toContain('[별표 1] 공무원의 초임호봉표(제8조와 관련)');
    expect(t).toContain('[별표 2] 일반직공무원 등의 경력환산율표(별표 1 관련)');
  });

  it('근무시간(복무규정 제2조)은 기본 구역과 같고, 지방공휴일은 조례로 지정한다(넣지 않는다)', () => {
    const t = body('local-service-reg-leave.txt');
    expect(t).toContain(
      '공무원의 1일 근무시간은 9시부터 18시까지로 하며, 점심시간은 12시부터 13시까지로 한다',
    );
    expect(r2026.workHours).toMatchObject({
      start: '09:00',
      end: '18:00',
      lunchStart: '12:00',
      lunchEnd: '13:00',
    });
    expect(lg.workHoursNote).toContain('점심시간은 기관에서 1시간 범위로');
    const h = body('local-holiday-regulation.txt');
    expect(h).toContain('조례로 다음 각 호의 요건을 모두 갖춘 날을 지방공휴일로 지정할 수 있다');
    expect(lg.payday.note).toContain('지방공휴일은 월급날 당김에 넣지 않았어요');
  });
});

// 지방 덮어쓰기 중 국가 기본 구역과 같은 값으로 적은 항목은, 해가 바뀌어 국가 값만 고치고 지방을 잊으면 어긋난다.
// 모든 연도 파일에서 같은지 보고, 다르면 지방 원문을 다시 확인하게 한다(같아야 하는 까닭: 지방 원문이 같은 숫자다).
describe('지방 일반직(#31): 같은 값 감시', () => {
  const MESSAGE = '국가 값이 바뀌었어요. 지방 원문을 다시 확인해 주세요';
  const strip = <T extends object>(v: Avail<T> | undefined | object): Record<string, unknown> => {
    if (!v || !isAvailable(v as Avail<T>)) throw new Error('꺼진 항목');
    const { source: _s, note: _n, ...rest } = v as Record<string, unknown>;
    return rest;
  };
  it.each(files.map((f) => f.year))('%i년', (year) => {
    const r = resolveRules(registry, year);
    const lg = r.tracks.items.localGeneral;
    const same = (label: string, local: unknown, base: unknown) =>
      expect(local, `${year}년 ${label}: ${MESSAGE}`).toEqual(base);
    same('정기승급', strip(lg.stepRaise), strip(r.stepRaise));
    same('승진 시 호봉', strip(lg.promotionStep), strip(r.promotionStep));
    const { rankLimit: _rl, ...retBase } = strip(r.retirement);
    same('정년', strip(lg.retirement), retBase);
    same('시보', strip(lg.probation), strip(r.probation));
    same('승진소요 최저연수', strip(lg.minService), strip(r.promotion.minService));
    const long = strip(lg.longService);
    const longBase = strip(r.promotion.longService);
    same('근속승진기간', long.monthsByGrade, longBase.monthsByGrade);
    same('근속승진 상한 직급', long.quotaTo, longBase.quotaTo);
    same('연가 일수 표', strip(lg.leaveAnnual).tiers, r.leave.annual.tiers);
    same('연가 미리 쓰기 표', strip(lg.leaveAdvance), strip(r.leave.advance));
    // 지급 조건 글자(payCondition)는 원문이 달라 일부러 다르다(국가 권장연가, 지방 조례)
    const { payCondition: _lc, ...lgComp } = strip(lg.leaveCompensation);
    const { payCondition: _bc, ...baseComp } = strip(r.leave.compensation);
    same('연가보상비', lgComp, baseComp);
    const dil = lg.diligence;
    if (!dil || !isAvailable(dil)) throw new Error('꺼진 항목');
    same('정근수당', strip(dil.diligence), strip(r.allowances.diligence));
    same('정근수당 가산금', strip(dil.extra), strip(r.allowances.diligenceExtra));
    same('명절휴가비', strip(lg.holidayBonus), strip(r.allowances.holidayBonus));
    same('대우공무원수당', strip(lg.seniorAllowance), strip(r.allowances.seniorTreatment));
    same('직급보조비', strip(lg.positionAllowance), strip(r.allowances.position));
    same('하루 연가 시간', lg.leaveUnits?.hoursPerDay, r.leave.units.hoursPerDay);
    same('연도 중 임용 계산', strip(lg.leaveFirstYear), strip(r.leave.firstYear));
    // 지방이 따로 적지 않고 기본 구역을 그대로 쓰는 값(지방 원문과 같아야 한다)
    same('정액급식비', r.allowances.meal.amount, 160_000);
    same(
      '근무시간',
      [r.workHours.start, r.workHours.end, r.workHours.lunchStart, r.workHours.lunchEnd],
      ['09:00', '18:00', '12:00', '13:00'],
    );
    // 일부러 다른 값(원문이 다르다)
    expect(lg.payday.defaultDay).not.toBe(r.payday.defaultDay);
    expect(long.reviewLeadDays).toBeNull();
    expect(lg.leaveUnits?.halfDayHours).toBeNull();
  });
});

// ───────────────────────── 연가보상비·연가 저축(#33): 발췌본과 대조 ─────────────────────────
describe('연가보상비·연가 저축(#33): 발췌본과 대조', () => {
  const snap = (name: string) => readFileSync(join(ROOT, 'docs/sources/2026', name), 'utf8');
  const body = (name: string) =>
    snap(name)
      .split('\n')
      .filter((l) => !l.startsWith('#'))
      .join('\n');
  const squash = (text: string) => text.replace(/\s+/g, '');
  const comp = r2026.leave.compensation;
  const saving = r2026.leave.saving;
  const items = r2026.tracks.items;
  const NEW = [
    'pay-directive-leave-comp.txt',
    'service-directive-saving.txt',
    'service-reg-saving.txt',
    'treasury-act-art47.txt',
    'local-accounting-act-art55.txt',
  ];

  it('새 발췌본 5개는 머리말 4줄(제목·출처·조회·비고) 형식이다', () => {
    for (const name of NEW) {
      const head = snap(name).split('\n').slice(0, 5);
      expect(head[0], name).toMatch(/^# \S/);
      expect(head[1], name).toMatch(/^# 출처: .+\[시행 \d{4}\. \d{1,2}\. \d{1,2}\.\] \[.+제\d+호/);
      expect(head[2], name).toMatch(/^# 조회: \d{4}-\d{2}-\d{2}/);
      expect(head[3], name).toMatch(/^# 비고: /);
      expect(head[4], name).toBe('');
    }
  });

  it('6월 30일 기준(5일분, 남은 연가 10일 이상)·퇴직(10일 이내)은 수당규정 제18조의5제3항·제4항과 같다', () => {
    const t = body('allowance-reg-articles.txt');
    const m3 = /6월 30일 현재 연가잔여일수가 (\d+)일 이상인 사람/.exec(t);
    const m31 = /6월 30일 현재의 월봉급액의 (\d+)퍼센트 × 1\/(\d+) × (\d+)일/.exec(t);
    const m41 = /6월 30일 이전에 퇴직하는 경우: .*연가보상일수\((\d+)일 이내\)/.exec(t);
    expect(Number(m3?.[1])).toBe(comp.midYear.minRemainingDays);
    expect(Number(m31?.[1]) / 100).toBe(comp.rate);
    expect(Number(m31?.[2])).toBe(comp.divisor);
    expect(Number(m31?.[3])).toBe(comp.midYear.days);
    expect(Number(m41?.[1])).toBe(comp.retire.beforeJulyMaxDays);
    expect(comp.midYear).toMatchObject({ month: 6, day: 30 });
    expect(t).toContain('6월 30일 및 12월 31일 현재의 월봉급액');
    expect(t).toContain('퇴직일 전일의 월봉급액');
    // 상반기 지급은 기관이 하지 않을 수 있다(업무지침 가.4))
    expect(body('pay-directive-leave-comp.txt')).toContain(
      '12월 31일 기준으로 연 1회만 연가보상비를 지급할 수 있다',
    );
    expect(comp.midYear.optional).toBe(true);
    // 20일 상한(복무규정 제16조제5항)
    const m20 = /연가대상 일수는 (\d+)일을 초과할 수 없다/.exec(body('service-reg-leave.txt'));
    expect(Number(m20?.[1])).toBe(comp.maxDays);
  });

  it('끝수: 국가는 국고금 관리법 제47조제1항(10원 미만 버림), 시·도가 주면 지방회계법 제55조(버림이 선택)', () => {
    const m = /(\d+)원 미만의 끝수가 있을 때에는 그 끝수는 계산하지 아니하고/.exec(
      body('treasury-act-art47.txt'),
    );
    expect(Number(m?.[1])).toBe(comp.roundTo);
    expect(comp.source.also?.map((a) => a.law)).toEqual(
      expect.arrayContaining(['service', 'payDirective', 'treasuryAct']),
    );
    expect(body('local-accounting-act-art55.txt')).toContain('10원 미만은 계산하지 아니할 수 있고');
    for (const id of ['fire', 'localGeneral'] as const) {
      const note = items[id].compRoundingNote;
      expect(note?.source, id).toMatchObject({
        law: 'localAccountingAct',
        article: '제55조',
        snapshot: 'local-accounting-act-art55.txt',
      });
      expect(note?.text, id).toContain('지방회계법 제55조');
    }
    // 국가가 지급하는 직종에는 각주가 없다
    for (const id of ['general', 'police', 'coastGuard', 'teacher'] as const)
      expect(items[id].compRoundingNote, id).toBeUndefined();
  });

  it("업무지침 절 번호는 '제7장 Ⅶ. 3. 연가보상비'(Ⅲ 은 가계보전수당)", () => {
    expect(snap('pay-directive-leave-comp.txt').split('\n')[0]).toContain('제7장 Ⅶ. 3. 연가보상비');
    const also = comp.source.also?.find((a) => a.law === 'payDirective');
    expect(also).toMatchObject({
      article: '제7장 Ⅶ. 3. 연가보상비',
      snapshot: 'pay-directive-leave-comp.txt',
    });
  });

  it('업무지침 예시 금액(449,100·556,140·278,070·666,410)과 정산(107,040 지급·171,030 환수)을 같은 줄의 봉급·일수로 다시 셈한다', () => {
    const t = body('pay-directive-leave-comp.txt');
    const num = (s: string) => Number(s.replaceAll(',', ''));
    const re = /([\d,]+)원 × 86% × 1\/30 × (\d+) = ([\d,]+)원/g;
    const seen = new Set<number>();
    for (const m of t.matchAll(re)) {
      const [monthly, days, amount] = [num(m[1] as string), Number(m[2]), num(m[3] as string)];
      const won = Math.floor(
        (monthly * Math.round(comp.rate * 1000) * days) / (1000 * comp.divisor),
      );
      expect(Math.floor(won / comp.roundTo) * comp.roundTo, m[0]).toBe(amount);
      seen.add(amount);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual([278_070, 449_100, 556_140, 666_410]);
    expect(t).toContain('449,100원을 제외한 107,040원을 지급함');
    expect(t).toContain('449,100원을 제외한 171,030원을 환수함');
    expect(556_140 - 449_100).toBe(107_040);
    expect(278_070 - 449_100).toBe(-171_030);
    // 예시의 봉급은 2026년 봉급표 7급 10·11호봉, 5급 15호봉이다
    expect(r2026.salary.table['7'][9]).toBe(3_133_300);
    expect(r2026.salary.table['7'][10]).toBe(3_233_400);
    expect(r2026.salary.table['5'][14]).toBe(4_649_400);
  });

  it('연가 저축: 다음 해 1월 1일·다음 달 1일부터, 먼저 저축한 것부터, 소멸시효 폐지, 끝자리 자동 저축, 권장 연가 10일·3월 31일', () => {
    const d = squash(body('service-directive-saving.txt'));
    expect(d).toContain(squash('저축연가는 저축하는 연도의 다음해 1월 1일부터 사용할 수 있음'));
    expect(saving.availableFrom).toBe('nextYear');
    expect(d).toContain(squash('이월 저축한 연가는 익월 1일부터 사용할 수 있음'));
    expect(saving.overtimeAvailableFrom).toBe('nextMonth');
    expect(d).toContain(squash('최초 저축한 연가일수부터'));
    expect(saving.order).toBe('oldest-first');
    expect(d).toContain(squash('저축연가 소멸시효 폐지'));
    expect(saving.expires).toBe('never');
    expect(d).toContain(squash('8시간 미만의 잔여연가는 자동으로 이월·저축'));
    expect(saving.autoCarryUnderDay).toBe(true);
    const r = squash(body('service-reg-leave.txt'));
    expect(r).toContain(squash('매년 3월 31일까지'));
    expect(r).toContain(squash('10일 이상의 권장 연가 일수'));
    expect(saving.recommended).toEqual({ minDays: 10, noticeBy: '03-31' });
    expect(r).toContain(
      squash(
        '인사혁신처장이 정하는 사유를 제외하고는 제16조제5항에 따른 연가보상비를 지급하지 않는다',
      ),
    );
    expect(saving.compensated).toBe(false);
  });

  it('가산 힌트(#33 묶음 2): 제15조제3항제2호와 예규 (2)(나)·(다)의 판정 글이 발췌본에 있다. 지방 일반직은 준비 중', () => {
    expect(saving.uncompensatedBonus?.source).toMatchObject({
      law: 'service',
      article: '제15조제3항제2호',
      snapshot: 'service-reg-leave.txt',
    });
    const r = squash(body('service-reg-leave.txt'));
    expect(r).toContain(
      squash('제16조제5항에 따른 연가보상비를 받지 못한 연가 일수가 남아 있는 공무원'),
    );
    const d = squash(body('service-directive-saving.txt'));
    expect(d).toContain(squash('1월 2일 이후 임용자는 제외'));
    expect(d).toContain(squash('지급일수를 초과한 미사용 연가 일수가 1일 이상 있는 경우에'));
    expect(d).toContain(squash('연가보상을 받고 남은 연가를 모두 저축하였다면'));
    const lg = items.localGeneral.leaveSaving;
    expect(lg && isAvailable(lg) ? lg.uncompensatedBonus : 'off').toBeNull();
  });

  it('직종별 연가 저축: 경찰·해양경찰·소방은 국가 규정 적용, 교원은 해당 없음, 지방 일반직은 지방 원문', () => {
    expect(items.police.applies?.leaveSaving).toMatchObject({ law: 'policeService' });
    expect(items.coastGuard.applies?.leaveSaving).toMatchObject({ law: 'policeService' });
    expect(items.fire.applies?.leaveSaving).toMatchObject({ law: 'fireService' });
    const teacher = items.teacher.leaveSaving;
    expect(teacher).toMatchObject({ status: 'none' });
    expect((teacher as { reason: string }).reason).toContain('제16조의3');
    expect(body('teacher-leave-directive.txt')).toMatch(/제10조[^\n]*제16조의3/);
    // 지방: 지방 원문에 있는 칸만 값이 있고, 국가 예규에서 온 칸은 null(준비 중)
    const lg = items.localGeneral.leaveSaving;
    if (!lg || !isAvailable(lg)) throw new Error('지방 일반직 연가 저축이 꺼져 있다');
    expect(lg.source).toMatchObject({
      law: 'localService',
      snapshot: 'local-service-reg-leave.txt',
    });
    expect(lg).toMatchObject({
      availableFrom: null,
      overtimeAvailableFrom: null,
      order: null,
      expires: null,
      recommended: null,
      autoCarryUnderDay: true,
      compensated: false,
    });
    const sv = squash(body('local-service-reg-leave.txt'));
    expect(sv).toContain(
      squash('8시간 미만의 연가 잔여분에 대해서는 연가보상비를 지급하지 않고 이월ㆍ저축한다'),
    );
    expect(sv).toContain(squash('이월ㆍ저축한 연가에 대해서는 연가보상비를 지급하지 않는다'));
  });

  it('연가 화면 문구(leaveScreen.savingCarryOver)와 연가 저축 항목이 어긋나지 않는다(false ⇔ 해당 없음)', () => {
    for (const [id, t] of Object.entries(items) as [string, TrackRules][]) {
      if (!t.leaveScreen) continue;
      const none =
        t.leaveSaving !== undefined &&
        !isAvailable(t.leaveSaving) &&
        (t.leaveSaving as { status: string }).status === 'none';
      expect(t.leaveScreen.savingCarryOver, id).toBe(!none);
    }
  });
});

describe('임용 전 군 복무(#34): 발췌본과 대조', () => {
  const snap = (name: string) => readFileSync(join(ROOT, 'docs/sources/2026', name), 'utf8');
  const body = (name: string) =>
    snap(name)
      .split('\n')
      .filter((l) => !l.startsWith('#'))
      .join('\n');
  /** 공백을 지우고 가운뎃점(ㆍ·ᆞ·･)을 같은 글자로 본다(PDF 마다 다른 글자가 섞인다) */
  const norm = (text: string) => text.replace(/\s+/g, '').replace(/[ᆞ･·]/g, 'ㆍ');
  const has = (name: string, phrase: string) => norm(body(name)).includes(norm(phrase));
  const ps = r2026.priorService;
  const items = r2026.tracks.items;
  const NEW = [
    'appointment-decree-art31-military.txt',
    'military-pension-act-art2.txt',
    'pay-directive-career-military.txt',
    'pay-reg-articles-initial-step.txt',
    'pay-reg-table15-initial-step.txt',
    'pay-reg-table16-career-rate.txt',
    'pay-reg-table22-25-teacher.txt',
    'pension-act-art25-service.txt',
    'service-directive-tenure.txt',
    'state-officials-act-art2-71-72.txt',
  ];

  it('새 발췌본 10개는 머리말 4줄 형식이고, 원문 줄 끝에 편집 표시 "(발췌)"를 붙이지 않는다', () => {
    for (const name of NEW) {
      const lines = snap(name).split('\n');
      expect(lines[0], name).toMatch(/^# \S/);
      expect(lines[1], name).toMatch(/^# 출처: .+\[시행 \d{4}\. \d{1,2}\. \d{1,2}\.\] \[.+제\d+호/);
      expect(lines[2], name).toMatch(/^# 조회: \d{4}-\d{2}-\d{2}/);
      expect(lines[3], name).toMatch(/^# 비고: /);
      expect(lines[4], name).toBe('');
      for (const line of lines.slice(5)) expect(line, name).not.toMatch(/\(발췌\)\s*$/);
    }
  });

  it('의무복무 3년 상한과 "+1"은 별표 15 제1호 나목 2)·비고와 같다', () => {
    expect(ps.initialStep.mandatoryCapMonths).toBe(36);
    expect(has('pay-reg-table15-initial-step.txt', '의무복무기간을 3년으로 산정한다')).toBe(true);
    expect(
      has('pay-reg-table15-initial-step.txt', '그 연수에 1을 더하여 초임호봉을 획정한다'),
    ).toBe(true);
    expect(
      has(
        'pay-reg-table15-initial-step.txt',
        '임용되는 계급보다 높은 계급의 경력은 임용되는 계급의 경력으로 본다',
      ),
    ).toBe(true);
    // 별표 15 제1호는 별표 3·4·8·10(일반직·공안·우정·경찰·소방) 봉급표에 쓰인다
    expect(
      has('pay-reg-table15-initial-step.txt', '별표 10(경찰·소방 등)의 봉급표를 적용받는 공무원'),
    ).toBe(true);
    expect(
      has(
        'pay-directive-career-military.txt',
        '의무복무기간이 3년을 초과하는 경우에는 의무복무기간을 3년으로 산정',
      ),
    ).toBe(true);
    expect(
      has(
        'pay-reg-articles-initial-step.txt',
        '초임호봉의 획정에 반영되지 아니한 잔여기간이 있으면 그 기간은 다음 승급기간에 산입한다',
      ),
    ).toBe(true);
    // 기간 셈: 30일은 1월, 남는 날 29일(사례 2)
    expect(has('pay-directive-career-military.txt', '30일은 1월로')).toBe(true);
    expect(has('pay-directive-career-military.txt', '29일로')).toBe(true);
  });

  it('형태별 이름 단서: 별표 16(현역·보충역·상근예비역·대체역), 업무지침(의무경찰·경비교도·부사관·장교), 산업기능요원', () => {
    expect(ps.initialStep.mandatoryKinds).toEqual(['enlisted', 'alternative', 'conversion']);
    expect(ps.initialStep.lowestRankKinds).toEqual(['cadre']);
    expect(has('pay-reg-table16-career-rate.txt', '현역으로 복무한 군 경력')).toBe(true);
    expect(has('pay-reg-table16-career-rate.txt', '보충역ㆍ상근예비역ㆍ대체역 경력을 포함')).toBe(
      true,
    );
    expect(has('pay-reg-table16-career-rate.txt', '100퍼센트')).toBe(true);
    expect(has('pay-directive-career-military.txt', '의무경찰대원')).toBe(true);
    expect(has('pay-directive-career-military.txt', '교정시설경비교도')).toBe(true);
    expect(has('pay-directive-career-military.txt', '병ㆍ부사관ㆍ준사관ㆍ장교')).toBe(true);
    expect(has('pay-reg-table16-career-rate.txt', '산업기능요원')).toBe(true);
    // 교원 정근수당 '준비 중'의 근거: 별표 22 제3호라목1)이 산업기능요원 등을 100퍼센트로 넣는다
    expect(
      has('pay-reg-table22-25-teacher.txt', '승선근무예비역으로 복무한 경력 — 100퍼센트'),
    ).toBe(true);
    expect(has('pay-reg-table22-25-teacher.txt', '현역으로 복무한 군 경력')).toBe(true);
  });

  it('연가 재직기간(leaveCredit): 공무원연금법 제25조·시행령 제18조, 군인연금법 제2조, 복무 예규 "신청 무관"', () => {
    expect(ps.leaveCredit).toMatchObject({
      kinds: ['enlisted', 'alternative', 'cadre'],
      excludedKinds: ['special'],
      startsAfterMonths: 1,
    });
    for (const phrase of [
      '현역병',
      '상근예비역소집',
      '사회복무요원',
      '대체복무요원',
      '퇴직한 공무원ㆍ군인',
    ])
      expect(has('pension-act-art25-service.txt', phrase), phrase).toBe(true);
    expect(has('military-pension-act-art2.txt', '부사관 이상의 현역 군인')).toBe(true);
    expect(
      has('service-directive-tenure.txt', '연금합산 신청 또는 기여금 불입여부에 관계없음'),
    ).toBe(true);
    // 복무규정 제15조제2항이 연가 재직기간을 공무원연금법 제25조에 따르게 한다
    expect(has('service-reg-leave.txt', '「공무원연금법」 제25조제1항부터 제3항까지')).toBe(true);
    // 두 목록은 겹치지 않고 닫힌 다섯 형태 안에 있다
    for (const rule of [ps.leaveCredit, ps.diligenceCredit]) {
      for (const k of [...rule.kinds, ...rule.excludedKinds])
        expect(PRIOR_SERVICE_KINDS).toContain(k);
      expect(rule.kinds.filter((k) => rule.excludedKinds.includes(k))).toEqual([]);
    }
  });

  it('정근수당 근무연수(diligenceCredit): 수당규정 제7조제4항·업무지침 제7장, 교원은 별표 22로 덮어쓴다', () => {
    expect(ps.diligenceCredit).toMatchObject({
      kinds: ['enlisted', 'alternative', 'conversion', 'cadre'],
      excludedKinds: ['special'],
    });
    expect(ps.diligenceCredit.startsAfterMonths).toBeUndefined();
    expect(
      has(
        'allowance-reg-articles.txt',
        '「국가공무원법」 제2조와 「지방공무원법」 제2조에 규정된 공무원으로 근무한 기간',
      ),
    ).toBe(true);
    expect(has('state-officials-act-art2-71-72.txt', '군인')).toBe(true);
    for (const phrase of [
      '공무원 임용 전이나 임용 후를 불문하고 현역군인 또는',
      '의무경찰이나 교정시설의 경비교도',
      '근무연수에 산입하는 기간',
      '호봉산정에 반영되는 유사경력은 정근수당 지급을 위한 근무연수',
      '교육공무원은 공무원보수규정 별표 22',
    ])
      expect(has('pay-directive-career-military.txt', phrase), phrase).toBe(true);
    const t = items.teacher.diligenceCredit;
    if (!t || !isAvailable(t)) throw new Error('교원 정근 크레딧이 없다');
    expect(t).toMatchObject({ kinds: ['enlisted', 'alternative', 'cadre'], excludedKinds: [] });
    expect(t.source).toMatchObject({ law: 'pay', snapshot: 'pay-reg-table22-25-teacher.txt' });
    // 정근수당 가산금은 이 앱이 계산하지 않는다 — 반영한다고 말하지 않는다
    expect(ps.diligenceCredit.source.note).toContain(
      '가산금은 이 서비스의 금액 계산에 아직 반영하지 않아요',
    );
  });

  it('승진소요최저연수 문구의 근거: 임용령 제31조제9항 "인사혁신처장이 정하는 바에 따라"(반영하지 않는다)', () => {
    expect(has('appointment-decree-art31-military.txt', '인사혁신처장이 정하는 바에 따라')).toBe(
      true,
    );
    expect(has('appointment-decree-art31-military.txt', '해당 계급 상당 이상의')).toBe(true);
  });

  it('직종 데이터: 경찰·해양경찰·소방 적용, 교원 초임호봉 준비 중, 지방 일반직 셋 다 준비 중(T23·T46)', () => {
    for (const id of ['police', 'coastGuard', 'fire'] as const) {
      for (const f of ['initialStep', 'leaveCredit', 'diligenceCredit'] as const)
        expect(items[id].applies?.[f], `${id}.${f}`).toBeDefined();
    }
    expect(items.teacher.initialStep).toMatchObject({ status: 'pending' });
    expect(items.teacher.applies?.leaveCredit).toMatchObject({ law: 'teacherLeave' });
    for (const f of ['initialStep', 'leaveCredit', 'diligenceCredit'] as const)
      expect(items.localGeneral[f], f).toMatchObject({ status: 'pending' });
    // 외무·군무원·그 밖의 특정직은 명시하지 않아 저절로 준비 중
    for (const id of ['foreign', 'militaryCivil', 'otherSpecial'] as const)
      for (const f of ['initialStep', 'leaveCredit', 'diligenceCredit'] as const)
        expect(items[id][f] ?? items[id].applies?.[f], `${id}.${f}`).toBeUndefined();
  });
});

// ───────────────────────── 보수 업무지침 원문 대조(#37): 퇴직하는 달·정근수당 ─────────────────────────
describe('보수 업무지침 원문 대조(#37): 퇴직하는 달의 봉급·정근수당·정근수당 가산금', () => {
  const snap = (name: string) => readFileSync(join(ROOT, 'docs/sources/2026', name), 'utf8');
  const body = (name: string) =>
    snap(name)
      .split('\n')
      .filter((l) => !l.startsWith('#'))
      .join('\n');
  const norm = (text: string) => text.replace(/\s+/g, '').replace(/[ᆞ･·]/g, 'ㆍ');
  const has = (name: string, phrase: string) => norm(body(name)).includes(norm(phrase));
  const SEP = 'pay-directive-separation.txt';
  const DIL = 'pay-directive-diligence.txt';
  const d = r2026.allowances.diligence;
  /** '’11.5.3' 같은 예시 날짜 → '2011-05-03' */
  const ymdOf = (yy: string, m: string, day: string): Ymd =>
    `20${yy}-${m.padStart(2, '0')}-${day.padStart(2, '0')}`;

  it('새 발췌본 2개는 머리말 4줄(제목·출처·조회·비고) 형식이고 지침 판(예규 제226호)이 laws.payDirective 와 같다', () => {
    for (const name of [SEP, DIL]) {
      const head = snap(name).split('\n').slice(0, 5);
      expect(head[0], name).toMatch(/^# 공무원보수 등의 업무지침 /);
      expect(head[1], name).toMatch(/^# 출처: .+\[시행 \d{4}\. \d{1,2}\. \d{1,2}\.\] \[.+제\d+호/);
      expect(head[1], name).toContain('[시행 2026. 10. 1.] [인사혁신처예규 제226호');
      expect(head[2], name).toMatch(/^# 조회: \d{4}-\d{2}-\d{2}/);
      expect(head[3], name).toMatch(/^# 비고: /);
      expect(head[4], name).toBe('');
    }
    expect(r2026.laws.payDirective?.promulgation).toContain('제226호');
  });

  it('근거 연결: 퇴직하는 달(국가)·정근수당·가산금에 업무지침이 함께 걸리고, 지방 일반직에는 걸리지 않는다', () => {
    expect(r2026.salary.calc.leaving.also).toEqual([
      expect.objectContaining({ law: 'payDirective', snapshot: SEP }),
    ]);
    expect(d.source.also).toEqual([
      expect.objectContaining({ law: 'payDirective', snapshot: DIL }),
    ]);
    expect(r2026.allowances.diligenceExtra.source.also).toEqual([
      expect.objectContaining({ law: 'payDirective', snapshot: DIL }),
    ]);
    // 업무지침으로 확인한 뒤에는 '확인하지 못했어요'라고 말하지 않는다
    expect(d.source.note).not.toContain('확인하지 못했어요');
    expect(d.source.note).toContain('6월 2일');
    // 정년퇴직하는 달의 봉급은 업무지침에도 없다(T51) — 그렇게 밝힌다
    expect(r2026.salary.calc.leaving.note).toContain(
      '정년퇴직하는 달의 봉급을 따로 정한 글은 업무지침에도 없어요',
    );
    const lg = r2026.tracks.items.localGeneral;
    expect(lg.payCalc?.leaving.also ?? []).toEqual([]);
  });

  it('제24조의 "5년 이상 근속"·"월 중 15일": 지침의 풀이 문장과 규정 원문의 숫자가 같다', () => {
    expect(
      has(
        SEP,
        '“5년 이상 근속”이라 함은 공무원 신분(임용관계)이 끊임없이 연결되어 계속되면서 실제로 근무한 기간(휴직, 강등(직무에 종사하지 못하는 3개월)･정직, 직위해제 기간은 제외)이 5년 이상이 되는 것을 말한다.',
      ),
    ).toBe(true);
    expect(
      has(SEP, '영 제15조(승급기간의 특례)의 각 호에 해당하는 경우에는 실제근무기간으로 본다'),
    ).toBe(true);
    const m = /“월중 면직”이라 함은 월 중에 (\d+)일 이상 근무한 후 면직한 경우를 말한다/.exec(
      body(SEP),
    );
    const reg = /(\d+)년 이상 근속한 공무원이 월 중에 (\d+)일 이상을 근무한 후 면직되는 경우/.exec(
      body('pay-reg-articles-separation.txt'),
    );
    expect(Number(m?.[1])).toBe(15);
    expect(Number(reg?.[2])).toBe(Number(m?.[1]));
    expect(Number(reg?.[1])).toBe(5);
  });

  it('예시 1: ’11.5.3 퇴직이면 "5.1～2까지 2일간 근무" — 그만둔 날은 근무 날수에 넣지 않고, 일요일(5.1)은 넣는다', () => {
    const t = body(SEP);
    const m = /’(\d\d)\.(\d+)\.1 복직한 뒤 ’\d\d\.\d+\.(\d+) 퇴직한/.exec(t);
    const w = /(\d+)\.(\d+)～(\d+)까지 (\d+)일간 근무/.exec(t);
    expect(m && w).toBeTruthy();
    const [yy, mm, leaveDay] = [m?.[1] as string, m?.[2] as string, Number(m?.[3])];
    const first = ymdOf(yy, mm, w?.[2] as string);
    const last = ymdOf(yy, mm, w?.[3] as string);
    const worked = Number(w?.[4]);
    // 근무한 마지막 날은 퇴직일 전날
    expect(last).toBe(addDays(ymdOf(yy, mm, String(leaveDay)), -1));
    // 달력 날수 그대로(일요일 포함)
    expect(diffDays(first, last) + 1).toBe(worked);
    expect(dayOfWeek(first)).toBe(0);
    expect(worked).toBeLessThan(15);
  });

  it('예시 2: ’11.3.16 면직에 그 달 봉급 전액 — 3월 1~15일은 달력으로 15일, 평일로는 15일이 못 된다(달력 날수로 센다)', () => {
    const t = body(SEP);
    const m = /중인 ’(\d\d)\.(\d+)\.(\d+)에\s*면직한 경우/.exec(t);
    expect(m).toBeTruthy();
    expect(has(SEP, '월중 면직(16일)하였으므로 그달의 봉급을 모두 지급하되')).toBe(true);
    const [yy, mm, day] = [m?.[1] as string, m?.[2] as string, Number(m?.[3])];
    const firstOfMonth = ymdOf(yy, mm, '1');
    const lastWorked = addDays(ymdOf(yy, mm, String(day)), -1);
    const calendarDays = diffDays(firstOfMonth, lastWorked) + 1;
    let weekdays = 0;
    for (let x = firstOfMonth; x <= lastWorked; x = addDays(x, 1)) {
      const w = dayOfWeek(x);
      if (w !== 0 && w !== 6) weekdays += 1;
    }
    expect(calendarDays).toBeGreaterThanOrEqual(15);
    // 공휴일(3월 1일)을 빼지 않아도 평일은 15일이 안 된다
    expect(weekdays).toBeLessThan(15);
  });

  it('정근수당 지급 요건: 지침 문장이 수당규정 제7조제1항과 같고, "1개월"은 역(曆)으로 센다', () => {
    for (const phrase of [
      '1월 1일 현재 공무원의 신분을 보유하고 봉급이 지급되는 자 중 지급대상기간인 전년도 7월 1일부터 12월 31일까지의 기간 중 1개월 이상 봉급이 지급된 공무원',
      '7월 1일 현재 공무원의 신분을 보유하고 봉급이 지급되는 자 중 지급대상기간인 해당연도 1월 1일부터 6월 30일까지의 기간 중 1개월 이상 봉급이 지급된 공무원',
      '“1개월”은 역(曆)에 의한 방법으로 계산하되, 기간을 합산하는 경우 30일을 1개월로 계산한다.',
      '나. 지급시기 : 매년 1월과 7월의 보수지급일',
      '“월봉급액”이란 해당 공무원의 1월 1일 및 7월 1일 현재 봉급표상의 월봉급액을 말함',
      '7월 1일자로 호봉이 승급된 자의 경우 7월에 지급되는 정근수당은 승급된 호봉의 봉급표상 월봉급액을 기준으로 지급함',
      '1) 기준일 : 매달 1일',
      '실제 근무한 기간이 15일 이상인 경우는 1개월로 계산하고, 15일 미만인 경우에는 계산하지 않음',
    ])
      expect(has(DIL, phrase), phrase).toBe(true);
    expect(has('allowance-reg-articles.txt', '1개월 이상 봉급이 지급된 공무원')).toBe(true);
    expect(d.payMonths).toEqual([1, 7]);
    expect(d.periodMonths).toBe(6);
    expect(d.minMonthsToQualify).toBe(1);
    expect(d.minDaysForMonth).toBe(15);
  });

  it('정근수당 지급률 표(지침 363쪽)가 데이터의 tiers 와 같다', () => {
    const rows = [...body(DIL).matchAll(/(\d+)년 (미만|이상) \| (\d+)%/g)].map((x) => ({
      underYears: x[2] === '미만' ? Number(x[1]) : null,
      rate: Number(x[3]) / 100,
    }));
    const sorted = rows.sort((a, b) => (a.underYears ?? 99) - (b.underYears ?? 99));
    expect(sorted).toEqual(d.tiers);
  });

  it('신규 임용자(#4): 6월 1일(12월 1일) 임용은 1/6, 6월 2일(12월 2일) 이후 임용은 지급하지 않는다 — 한 해 모든 임용일', () => {
    expect(
      has(
        DIL,
        '전년도 12월 1일(해당연도 6월 1일) 신규채용자는 해당연도 1월(7월)에 영 제7조제1항에 따른 정근수당액의 1/6을 지급하나, 전년도 12월 2일(해당연도 6월 2일)이후에 신규채용된 자의 경우에는 해당연도 1월(7월) 정근수당의 지급요건에 해당되지 않으므로 정근수당을 지급하지 않음',
      ),
    ).toBe(true);
    let checked = 0;
    for (const [basis, lastOk, periodStart] of [
      ['2026-07-01', '2026-06-01', '2026-01-01'],
      ['2027-01-01', '2026-12-01', '2026-07-01'],
      ['2028-07-01', '2028-06-01', '2028-01-01'], // 윤년
    ] as const) {
      for (let hire: Ymd = addDays(periodStart, -40); hire <= basis; hire = addDays(hire, 1)) {
        const ok = hire <= lastOk;
        expect(diligenceQualifies(d, hire, basis), `${hire} → ${basis}`).toBe(ok);
        checked += 1;
      }
      expect(diligencePeriodMonths(d, lastOk, basis)).toBe(1);
    }
    expect(checked).toBeGreaterThan(500);
  });

  it('신규채용 예시: 2026.5.1. 임용은 2/6, 2026.6.7. 임용은 "1개월 이상 봉급이 지급되지 아니한 자"(24일 — 15일 이상이어도 자격 없음)', () => {
    const t = body(DIL);
    const five =
      /(\d{4})\.(\d+)\.(\d+)\. 신규채용자\(군 복무경력 24개월이 있는 경우\).*?정근수당액×(\d)월\(실제 근무한 기간 : ’\d\d\.(\d+)\.(\d+)\.～(\d+)\.(\d+)\.\) ÷(\d)월/s.exec(
        t,
      );
    expect(five).toBeTruthy();
    const hire5 = `${five?.[1]}-${(five?.[2] as string).padStart(2, '0')}-${(five?.[3] as string).padStart(2, '0')}`;
    expect(diligenceQualifies(d, hire5, '2026-07-01')).toBe(true);
    expect(diligencePeriodMonths(d, hire5, '2026-07-01')).toBe(Number(five?.[4]));
    expect(d.periodMonths).toBe(Number(five?.[9]));
    const six =
      /(\d{4})\.(\d+)\.(\d+)\. 신규채용자의 2026\. 7월 정근수당 지급방법\s*- 지급대상기간 중 1개월 이상 봉급이 지급되지 아니한 자로 지급요건에 부적합/.exec(
        t,
      );
    expect(six).toBeTruthy();
    const hire6 = `${six?.[1]}-${(six?.[2] as string).padStart(2, '0')}-${(six?.[3] as string).padStart(2, '0')}`;
    expect(hire6).toBe('2026-06-07');
    // 6.7.~6.30. 은 24일(15일 이상)이지만 자격은 '1개월 이상'으로 본다
    expect(diffDays(hire6, '2026-07-01')).toBeGreaterThanOrEqual(d.minDaysForMonth);
    expect(diligenceQualifies(d, hire6, '2026-07-01')).toBe(false);
  });

  it('정근수당 가산금: 근무연수는 정근수당과 같이 매달 1일 — "2026.2.2.에 5년 도달 → 3월부터 50,000원"', () => {
    expect(has(DIL, '다. 근무연수 계산 : 정근수당의 근무연수 계산방법과 동일')).toBe(true);
    expect(
      has(
        DIL,
        '근무연수가 매달 1일에 계산되므로 2026. 3월부터 정근수당 가산금 50,000원을 지급할 수 있음',
      ),
    ).toBe(true);
    // 5년에 이르는 날이 2026-02-02 인 사람(첫날을 넣어 세면 2021-02-03 임용, 넣지 않으면 2021-02-02 임용) 어느 쪽이든
    for (const hire of ['2021-02-02', '2021-02-03']) {
      expect(diligenceYears(hire, ZERO_SPAN, '2026-02-01'), hire).toBe(4);
      expect(diligenceYears(hire, ZERO_SPAN, '2026-03-01'), hire).toBe(5);
    }
    const extra = r2026.allowances.diligenceExtra.tiers;
    const at = (years: number) => extra.find((x) => x.underYears === null || years < x.underYears);
    expect(at(5)?.amount).toBe(50_000);
    expect(at(4)?.amount).toBe(30_000);
    // 지침 표(전 공무원 열)와 데이터
    for (const [label, amount] of [
      ['5년 미만 | 30,000원', 30_000],
      ['5년 이상 7년 미만 | 50,000원', 50_000],
      ['7년 이상 10년 미만 | 50,000원', 50_000],
      ['10년 이상 15년 미만 | 60,000원', 60_000],
      ['15년 이상 20년 미만 | 80,000원', 80_000],
      ['20년 이상 | 100,000원', 100_000],
    ] as const) {
      expect(body(DIL), label).toContain(label);
      const years = Number(/^(\d+)년 (이상|미만)/.exec(label)?.[1]);
      const probe = label.startsWith('5년 미만') ? years - 1 : years;
      expect(at(probe)?.amount, label).toBe(amount);
    }
    expect(
      has(
        DIL,
        '근무연수가 20년이상 25년 미만인 사람에게는 월10,000원을, 25년 이상인 사람에게는 월 30,000원을 가산하여 지급한다',
      ),
    ).toBe(true);
    expect(r2026.allowances.diligenceExtra.additional).toEqual([
      { fromYears: 20, toYears: 25, amount: 10_000 },
      { fromYears: 25, toYears: null, amount: 30_000 },
    ]);
  });

  it('가산금의 월 중 면직은 "면직일의 전일까지"이고 그 목록에 당연퇴직이 있다. 정년 등 퇴직하는 달의 수당은 전액(봉급이 아니라 수당)', () => {
    expect(
      has(
        SEP,
        '월 중 면직(의원면직･직권면직･당연퇴직･파면･해임 등)의 경우 면직일의 전일까지의 일수에 대하여 그 달의 정근수당 가산금(추가 가산금 포함)을 일할계산하여 지급한다.',
      ),
    ).toBe(true);
    expect(has(SEP, '2026.1.1.부터 2026.1.26.까지의 정근수당 가산금을 지급받을 수 있음')).toBe(
      true,
    );
    expect(has(SEP, '마. 정년･명예･조기･자진 퇴직 및 공무상 사망시 수당 등의 지급방법')).toBe(true);
    expect(has(SEP, '퇴직한 날이 속하는 달의 수당 등')).toBe(true);
  });
});
