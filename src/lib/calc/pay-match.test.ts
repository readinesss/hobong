/**
 * 명세서 본봉으로 내 호봉 맞춰 보기(#56). 금액은 모두 규정 데이터(2026년 봉급표)에서 읽는다 — 테스트에 금액을 적지 않는다.
 */
import { describe, expect, it } from 'vitest';
import { rulesFor } from '../rules/index.ts';
import { resolveCareer, selectableRanks, type CareerSel } from '../rules/career.ts';
import { isAvailable, TRACK_IDS, type Rules } from '../rules/types.ts';
import {
  applicableStep,
  matchBasePay,
  normalizeSel,
  otherRankInTrack,
  parseWon,
  payCells,
  SLIP_AMOUNT_MAX,
  type PayMatch,
} from './pay-match.ts';

const rules = rulesFor(2026);
const row = (sel: CareerSel): number[] => {
  const pay = resolveCareer(rules, sel).pay;
  if (!isAvailable(pay)) throw new Error('봉급표 없음');
  return pay.row;
};
const G9: CareerSel = { track: 'general', payTable: 'table3', rank: '9' };
const nineTwo = row(G9)[1] as number;
const exact = (m: PayMatch) => {
  if (m.status !== 'exact') throw new Error(`exact 가 아님: ${m.status}`);
  return m;
};

describe('parseWon — 명세서 금액 읽기', () => {
  it.each([
    ['2345600', 2_345_600],
    ['2,345,600', 2_345_600],
    ['2,345,600원', 2_345_600],
    [' ₩2,345,600 ', 2_345_600],
    ['２，３４５，６００원', 2_345_600],
    ['234만 5600원', 2_345_600],
    ['234만 5,600', 2_345_600],
    ['234만원', 2_340_000],
    ['234 만 56 원', 2_340_056],
  ])('%s → %d', (text, amount) => {
    expect(parseWon(text)).toEqual({ status: 'ok', amount });
  });
  it('빈칸은 empty, 이상한 글자는 invalid', () => {
    expect(parseWon('')).toEqual({ status: 'empty' });
    expect(parseWon('  원 ')).toEqual({ status: 'empty' });
    for (const bad of [
      '2.5',
      '-100',
      '0',
      'abc',
      '234만 12345',
      '2백만',
      '만',
      String(SLIP_AMOUNT_MAX + 1),
    ])
      expect(parseWon(bad), bad).toEqual({ status: 'invalid' });
  });
});

describe('payCells — 봉급표 칸 모으기', () => {
  it('고를 수 있는 모든 직종·봉급표·계급의 모든 호봉이 어느 칸의 주인으로 들어 있다(빠짐 없음)', () => {
    const cells = payCells(rules);
    for (const track of TRACK_IDS) {
      const t = rules.tracks.items[track];
      const tables = t.payTables.length > 1 ? t.payTables : [null];
      for (const payTable of tables)
        for (const r of selectableRanks(rules, track, payTable)) {
          const sel = { track, payTable, rank: r.key };
          const pay = resolveCareer(rules, sel).pay;
          if (!isAvailable(pay)) continue;
          pay.row.forEach((amount, i) => {
            const cell = cells.find(
              (c) => c.tableId === pay.tableId && c.column === pay.column && c.step === i + 1,
            );
            expect(cell?.amount, `${track} ${r.key} ${i + 1}`).toBe(amount);
            expect(
              cell?.owners.some(
                (o) => o.track === track && o.payTable === payTable && o.rank === r.key,
              ),
            ).toBe(true);
          });
        }
    }
  });
  it('봉급표가 준비 중인 직종(군무원·그 밖의 특정직)은 주인으로 나오지 않는다', () => {
    const owners = payCells(rules).flatMap((c) => c.owners.map((o) => o.track));
    expect(owners).not.toContain('militaryCivil');
    expect(owners).not.toContain('otherSpecial');
  });
});

describe('matchBasePay — 같은 금액 찾기', () => {
  it('별표 3 9급 2호봉 금액: 일반직·지방 일반직·외무가 같은 칸으로 묶이고, 현재 직종의 칸이 맨 앞', () => {
    const m = exact(matchBasePay(rules, nineTwo, G9));
    const first = m.cells[0];
    expect(first).toMatchObject({ tableId: 'table3', column: '9', step: 2, amount: nineTwo });
    expect(first?.owners.map((o) => o.label)).toEqual([
      '일반직 9급',
      '지방 일반직 9급',
      '외무 1등급',
    ]);
    // 같은 금액의 다른 칸(별표 8 등)도 모두 보인다
    for (const c of m.cells) expect(c.amount).toBe(nineTwo);
  });
  it('현재 직종이 지방 일반직이면 그 이름이 칸 안의 맨 앞', () => {
    const m = exact(
      matchBasePay(rules, nineTwo, { track: 'localGeneral', payTable: 'table3', rank: '9' }),
    );
    expect(m.cells[0]?.owners[0]?.label).toBe('지방 일반직 9급');
  });
  it('경찰·해양경찰·소방은 별표 10 의 같은 칸을 함께 쓴다', () => {
    const police = { track: 'police', payTable: null, rank: '경위' } as const;
    const amount = row(police)[11] as number;
    const m = exact(matchBasePay(rules, amount, police));
    expect(m.cells[0]?.owners.map((o) => o.label)).toEqual([
      '경찰 경위',
      '해양경찰 경위',
      '소방 소방위',
    ]);
  });
  it('교원은 계급 이름 없이 "교원"', () => {
    const teacher = { track: 'teacher', payTable: null, rank: '교원' } as const;
    const amount = row(teacher)[11] as number;
    const m = exact(matchBasePay(rules, amount, teacher));
    expect(m.cells[0]).toMatchObject({ annex: '별표 11', step: 12 });
    expect(m.cells[0]?.owners[0]?.label).toBe('교원');
  });
  it('같은 금액이 없으면 가장 가까운 칸과 차이(같은 거리면 위·아래 모두)', () => {
    const m = matchBasePay(rules, nineTwo + 1, G9);
    expect(m.status).toBe('near');
    if (m.status !== 'near') return;
    expect(m.cells[0]).toMatchObject({ tableId: 'table3', column: '9', step: 2, diff: 1 });
    const best = Math.min(...m.cells.map((c) => Math.abs(c.diff)));
    expect(best).toBe(1);
    for (const c of m.cells) expect(Math.abs(c.diff)).toBe(best);
    for (const c of payCells(rules))
      expect(Math.abs(nineTwo + 1 - c.amount)).toBeGreaterThanOrEqual(1);
  });
  it('표보다 훨씬 작거나 큰 금액도 가장 가까운 칸을 준다', () => {
    const all = payCells(rules).map((c) => c.amount);
    const low = matchBasePay(rules, 1);
    const high = matchBasePay(rules, SLIP_AMOUNT_MAX);
    expect(low.status === 'near' && low.cells[0]?.amount).toBe(Math.min(...all));
    expect(high.status === 'near' && high.cells[0]?.amount).toBe(Math.max(...all));
  });
});

describe('applicableStep — 내 정보에 넣어도 되는 때', () => {
  it('현재 직종·봉급표·계급의 한 칸뿐이면 그 호봉', () => {
    const m = matchBasePay(rules, nineTwo, G9);
    expect(applicableStep(m, G9, 5)).toBe(2);
    // 이미 그 호봉이면 넣을 것이 없다
    expect(applicableStep(m, G9, 2)).toBeNull();
  });
  it('우정직군(별표 8)을 고른 사람에게는 별표 8 칸으로 넣는다', () => {
    const postal: CareerSel = { track: 'general', payTable: 'table8', rank: '9' };
    const amount = row(postal)[1] as number;
    expect(applicableStep(matchBasePay(rules, amount, postal), postal, 1)).toBe(2);
  });
  it('현재 직종에 있지만 계급이 다르면 넣지 않고 그 계급을 알린다', () => {
    const g8: CareerSel = { track: 'general', payTable: 'table3', rank: '8' };
    const m = matchBasePay(rules, nineTwo, g8);
    expect(applicableStep(m, g8, 1)).toBeNull();
    expect(otherRankInTrack(m, g8).map((o) => o.label)).toEqual(['일반직 9급']);
  });
  it('현재 직종의 봉급표에 없으면 넣지 않는다(경찰이 별표 3 금액을 넣음)', () => {
    const police = normalizeSel(rules, { track: 'police', payTable: 'table3', rank: '순경' });
    expect(police.payTable).toBeNull();
    const m = matchBasePay(rules, row(G9)[4] as number, police);
    expect(m.status).toBe('exact');
    expect(applicableStep(m, police, 1)).toBeNull();
    expect(otherRankInTrack(m, police)).toEqual([]);
  });
  it('현재 직종 안에서 두 계급의 칸이 같은 금액이면(모호) 넣지 않는다', () => {
    // 2026년 별표 10 에서 두 열에 같은 금액이 있는 칸을 데이터에서 찾는다
    const t10 = (rules as Rules).payTables.items.table10;
    if (!t10) throw new Error('별표 10 없음');
    const seen = new Map<number, string>();
    let twin: { amount: number; columns: string[] } | null = null;
    for (const [column, amounts] of Object.entries(t10.table))
      for (const amount of amounts) {
        const other = seen.get(amount);
        if (other && other !== column) twin = { amount, columns: [other, column] };
        seen.set(amount, column);
      }
    expect(twin, '별표 10 에 두 열이 같은 금액인 칸이 있다').not.toBeNull();
    if (!twin) return;
    const rankOf = (column: string) =>
      rules.tracks.ladders.police?.ranks.find((r) => r.payColumn === column)?.key ?? null;
    const sel: CareerSel = {
      track: 'police',
      payTable: null,
      rank: rankOf(twin.columns[0] as string),
    };
    const m = exact(matchBasePay(rules, twin.amount, sel));
    expect(m.cells.length).toBeGreaterThanOrEqual(2);
    expect(applicableStep(m, sel, 1)).toBeNull();
  });
  it('가까운 칸(같은 금액 없음)으로는 넣지 않는다', () => {
    expect(applicableStep(matchBasePay(rules, nineTwo + 1, G9), G9, 5)).toBeNull();
  });
});
