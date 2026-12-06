import { describe, expect, it } from 'vitest';
import {
  appendStatement,
  emptyStatement,
  latestStatements,
  monthlyActual,
  monthlyActualItems,
  parsePayTsv,
  readStatement,
  seniorAllowanceCap,
  summarizeStatement,
} from '../../src/lib/store/payroll.ts';
import { emptyLife, readLife } from '../../src/lib/character/life.ts';

describe('개인별 명세', () => {
  const rows =
    parsePayTsv('지급\t기본급\t2,000,000\n지급\t가상수당\t100,000\n공제\t가상공제\t200,000') ?? [];
  const statement = { ...emptyStatement('2026-06'), rows, complete: true, declaredNet: 1900000 };
  it('지급·공제 합계와 실수령액, 미확인 및 불완전 상태를 구분한다', () => {
    expect(summarizeStatement(statement)).toEqual({
      gross: 2100000,
      deduction: 200000,
      net: 1900000,
      checks: [null, null, true],
    });
    expect(summarizeStatement({ ...statement, complete: false }).net).toBeNull();
    expect(summarizeStatement({ ...statement, declaredNet: 1 }).checks).toContain(false);
    expect(
      summarizeStatement({
        ...statement,
        rows: [{ side: 'pay', name: '미확인', amount: null, basis: '' }],
      }).net,
    ).toBeNull();
  });
  it('실제와 가상, 이전 정정 원문을 분리한다', () => {
    const a = appendStatement([], statement);
    if (!a) throw new Error('record');
    const b = appendStatement(a, { ...statement, kind: 'scenario' });
    if (!b) throw new Error('record');
    const c = appendStatement(b, { ...statement, declaredNet: null });
    if (!c) throw new Error('record');
    expect(c.length).toBe(3);
    expect(latestStatements(c)).toEqual([c[2], c[1]]);
    expect(latestStatements(c)[0]?.kind).toBe('actual');
    expect(appendStatement(c, c[2]!)).toBe(c);
    expect(readLife(JSON.stringify({ ...emptyLife(), payroll: c }))?.payroll).toEqual(c);
  });
  it('월별 실제 명세는 정정 전·예상·가상을 제외하며 중복 확인과 완전성이 필요하다', () => {
    const original = { ...statement, paidOn: '2026-06-25' };
    const corrected = {
      ...original,
      declaredNet: null,
      rows: [{ side: 'pay' as const, name: '기본급', amount: 100, basis: '' }],
    };
    const bonus = {
      ...corrected,
      label: '별도 지급',
      rows: [{ side: 'pay' as const, name: '추가지급', amount: 20, basis: '' }],
    };
    const records = [
      original,
      corrected,
      bonus,
      { ...bonus, kind: 'estimate' as const },
      { ...bonus, kind: 'scenario' as const },
    ];
    expect(monthlyActual(records, '2026-06', false)).toEqual({
      count: 2,
      incomplete: 0,
      totals: null,
    });
    expect(monthlyActual(records, '2026-06', true)).toEqual({
      count: 2,
      incomplete: 0,
      totals: { gross: 120, deduction: 0, net: 120 },
    });
    expect(
      monthlyActual([...records, { ...bonus, complete: false }], '2026-06', true).totals,
    ).toBeNull();
    expect(monthlyActual(records, '2026-07', true).totals).toBeNull();
  });
  it('월별 항목은 원래 명칭과 지급·공제 및 정산 부호를 유지한다', () => {
    const base = {
      ...emptyStatement('2026-06'),
      complete: true,
      rows: [
        { side: 'pay' as const, name: '기관 수당', amount: 100, basis: '' },
        { side: 'deduction' as const, name: '기관 수당', amount: 20, basis: '' },
      ],
    };
    const additional = {
      ...base,
      label: '추가',
      rows: [
        { side: 'pay' as const, name: '기관 수당', amount: 50, basis: '' },
        { side: 'deduction' as const, name: '기관 수당', amount: -5, basis: '' },
      ],
    };
    expect(monthlyActualItems([base, additional], '2026-06', false)).toBeNull();
    expect(
      monthlyActualItems([base, additional, { ...additional, kind: 'estimate' }], '2026-06', true),
    ).toEqual([
      { side: 'pay', name: '기관 수당', amount: 150, rows: 2 },
      { side: 'deduction', name: '기관 수당', amount: 15, rows: 2 },
    ]);
  });
  it('합계 행과 잘못된 숫자를 거부하고 음수 정산과 0을 보존한다', () => {
    expect(parsePayTsv('지급\t보 수 계\t100')).toBeNull();
    expect(parsePayTsv('공제\t<일반공제 계>\t100')).toBeNull();
    expect(parsePayTsv('지급\t수당\t1,00')).toBeNull();
    expect(parsePayTsv('공제\t환급\t-100')?.[0]?.amount).toBe(-100);
    expect(parsePayTsv('공제\t수당\t0')?.[0]?.amount).toBe(0);
    expect(readStatement({ ...statement, month: '2026-13' })).toBeNull();
  });
  it('저장 한도에 도달해도 동일한 명세 재저장은 허용하고 새 정정은 거절한다', () => {
    const records = Array.from({ length: 240 }, (_, i) => ({
      ...statement,
      label: '지급분 ' + i,
    }));
    expect(appendStatement(records, records[239]!)).toBe(records);
    expect(appendStatement(records, { ...records[239]!, declaredNet: null })).toBeNull();
  });
  it('대우수당 상한만 계산하고 미확인 값을 거부한다', () => {
    expect(seniorAllowanceCap(2000000, 2050000)).toBe(50000);
    expect(seniorAllowanceCap(2000000, 2200000)).toBe(82000);
    expect(seniorAllowanceCap(2000000, 1900000)).toBeNull();
  });
});
