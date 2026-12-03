import { describe, expect, it } from 'vitest';
import { Calendar } from '../../src/lib/calc/calendar.ts';
import { addDays, type Ymd } from '../../src/lib/calc/date.ts';
import { registry, rulesFor } from '../../src/lib/rules/index.ts';
import { buildRegistry, resolveRules } from '../../src/lib/rules/resolve.ts';
import type { RulesFile } from '../../src/lib/rules/types.ts';

function daily(cal: Calendar, from: Ymd, to: Ymd): number {
  let count = 0;
  for (let day = from; day < to; day = addDays(day, 1)) {
    if (cal.isWorkday(day)) count += 1;
  }
  return count;
}

describe('근무일 계산의 독립 일별 오라클', () => {
  const cal = new Calendar(rulesFor);

  it('주말·대체공휴일·윤년·연도 경계·자료 없는 해에서 일별 계산과 같다', () => {
    const ranges = [
      ['2026-09-23', '2026-09-29'],
      ['2026-12-28', '2027-01-05'],
      ['2027-02-06', '2027-02-10'],
      ['2027-05-01', '2027-05-04'],
      ['2028-02-28', '2028-03-02'],
      ['2026-01-01', '2026-01-01'],
      ['2026-02-01', '2026-01-01'],
      ['1990-01-01', '2060-01-01'],
    ] as const;
    for (const [from, to] of ranges) {
      expect(cal.workdaysBetween(from, to)).toBe(daily(cal, from, to));
    }
  });

  it('고정 시드의 1000개 기간에서 정확히 일치한다', () => {
    let seed = 173;
    const random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 1000; i += 1) {
      const from = addDays('2025-01-01', Math.floor(random() * 1461));
      const to = addDays(from, Math.floor(random() * 366));
      expect(cal.workdaysBetween(from, to)).toBe(daily(cal, from, to));
    }
  });

  it('1월 1일에 끝나는 범위에서 다음 해 규정을 읽지 않는다', () => {
    const limited = new Calendar((year) => {
      if (year !== 2026) throw new Error('범위 밖 규정 조회');
      return rulesFor(year);
    });
    expect(limited.workdaysBetween('2026-12-01', '2027-01-01')).toBe(
      daily(cal, '2026-12-01', '2027-01-01'),
    );
  });

  it('범위 끝 공휴일은 제외하고 주말 공휴일은 두 번 빼지 않는다', () => {
    expect(cal.workdaysBetween('2027-05-01', '2027-05-03')).toBe(0);
    expect(cal.workdaysBetween('2027-05-03', '2027-05-04')).toBe(0);
    expect(cal.workdaysBetween('2027-05-04', '2027-05-05')).toBe(1);
  });
});

describe('규정의 시간 방향과 출처', () => {
  function base(): RulesFile {
    const file = registry.get(2026);
    if (!file) throw new Error('2026년 규정 없음');
    return file;
  }

  it('상속한 공휴일은 적용하지 않되 원래 출처 연도를 보존한다', () => {
    const file = base();
    const next: RulesFile = {
      schema: 1,
      year: 2027,
      extends: 2026,
      target: file.target,
      status: 'partial',
      verifiedAt: '2027-01-01',
      laws: {},
    };
    const reg = buildRegistry([file, next]);
    for (const year of [2027, 2028]) {
      const rules = resolveRules(reg, year);
      expect(rules.holidays.items).toEqual([]);
      expect(rules.meta.sectionYear.holidays).toBe(2026);
    }
  });

  it('미래 연도의 규정을 상속하는 구성은 거부한다', () => {
    const file = base();
    const early: RulesFile = { ...file, year: 2025, extends: 2026 };
    expect(() => resolveRules(buildRegistry([file, early]), 2025)).toThrow(/이전 연도/);
  });
});
