/**
 * 명세서 본봉으로 내 호봉 맞춰 보기(#56) — 순수 함수.
 *
 * 사용자가 급여 명세서의 본봉(봉급) 금액을 넣으면 그 해 규정 데이터의 봉급표(앱이 계산하는 모든 직종·봉급표·계급)에서
 * 같은 금액의 칸을 찾는다. 금액은 규정 데이터에서만 읽는다(이 파일에 숫자를 적지 않는다).
 *
 * - 같은 봉급표의 같은 칸을 여러 직종이 함께 쓴다(별표 3 9급 = 일반직 9급 = 지방 일반직 9급 = 외무 1등급,
 *   별표 10 경위 = 경찰·해양경찰 경위 = 소방위). 칸 하나에 그 칸을 쓰는 직종·계급(owners)을 모은다.
 * - 같은 금액이 없으면 차이가 가장 작은 칸(같은 거리면 위·아래 모두)을 '가까운 칸'으로 돌려준다(참고용).
 * - 입력은 저장하지 않는다(화면이 들고만 있다).
 */
import { resolveCareer, rankLabel, selectableRanks, type CareerSel } from '../rules/career.ts';
import {
  isAvailable,
  TRACK_IDS,
  type PayTableId,
  type RankKey,
  type Rules,
  type TrackId,
} from '../rules/types.ts';

/** 입력으로 받는 가장 큰 금액(화면 입력의 상식선 — 규정 값이 아니다). 이보다 크면 잘못 넣은 것으로 본다 */
export const SLIP_AMOUNT_MAX = 99_999_999;

export type ParsedWon =
  { status: 'empty' } | { status: 'invalid' } | { status: 'ok'; amount: number };

/**
 * 명세서 금액 글자를 원 단위 정수로 읽는다.
 * 받는 모양: '2345600', '2,345,600', '2,345,600원', '₩2,345,600', '234만 5600원', '234만 5,600', '234만원'.
 * 띄어쓰기·쉼표·'원'·'₩'은 무시하고, 전각 숫자는 반각으로 읽는다. 소수점·음수·그 밖의 글자는 'invalid'.
 */
export function parseWon(text: string): ParsedWon {
  const s = text.normalize('NFKC').replace(/[\s,₩원]/g, '');
  if (s === '') return { status: 'empty' };
  let amount: number;
  const man = /^(\d+)만(\d*)$/.exec(s);
  if (man) {
    const rest = man[2] === '' ? 0 : Number(man[2]);
    // '만' 뒤는 만 원 아래 자리(0~9999)만 받는다('234만 12345' 는 잘못 넣은 것)
    if (rest >= 10_000) return { status: 'invalid' };
    amount = Number(man[1]) * 10_000 + rest;
  } else if (/^\d+$/.test(s)) amount = Number(s);
  else return { status: 'invalid' };
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > SLIP_AMOUNT_MAX)
    return { status: 'invalid' };
  return { status: 'ok', amount };
}

/** 봉급표 칸을 쓰는 직종·계급 하나 */
export interface PayCellOwner {
  track: TrackId;
  /** 고른 봉급표(일반직만. 그 밖은 null — 직종이 봉급표를 정한다) */
  payTable: PayTableId | null;
  rank: RankKey;
  /** '일반직 9급' · '일반직(별표 4) 9급' · '경찰 경위' · '교원'(계급 이름이 없는 직종) */
  label: string;
}

/** 봉급표의 한 칸(표·열·호봉) */
export interface PayCell {
  tableId: PayTableId;
  /** '별표 3' */
  annex: string;
  column: string;
  step: number;
  amount: number;
  /** 이 표를 가져온 연도 파일과 그 해 표로 확정됐는지 */
  tableYear: number;
  confirmed: boolean;
  owners: PayCellOwner[];
}

/** 가까운 칸: 넣은 금액 − 칸 금액(양수면 넣은 금액이 더 크다) */
export interface NearCell extends PayCell {
  diff: number;
}

export type PayMatch =
  | { status: 'exact'; amount: number; cells: PayCell[] }
  | { status: 'near'; amount: number; cells: NearCell[] }
  /** 고를 수 있는 봉급표가 하나도 없다(규정 데이터 문제) */
  | { status: 'none'; amount: number };

/** 칸을 쓰는 직종·계급의 화면 이름 */
function ownerLabel(rules: Rules, sel: CareerSel): string {
  const career = resolveCareer(rules, sel);
  const track = career.track;
  const table =
    track.payTables.length > 1 && career.payTableId && career.payTableId !== track.payTables[0]
      ? `(${career.payTableId.replace('table', '별표 ')})`
      : '';
  const rank = rankLabel(career);
  return `${track.label}${table}${rank ? ` ${rank}` : ''}`;
}

/** 직종 순서대로 고를 수 있는 모든 (직종, 봉급표, 계급) */
function allSelections(rules: Rules): CareerSel[] {
  const out: CareerSel[] = [];
  for (const track of TRACK_IDS) {
    const t = rules.tracks.items[track];
    if (!t) continue;
    const tables: (PayTableId | null)[] = t.payTables.length > 1 ? [...t.payTables] : [null];
    for (const payTable of tables) {
      for (const r of selectableRanks(rules, track, payTable))
        out.push({ track, payTable, rank: r.key });
    }
  }
  return out;
}

const cellCache = new WeakMap<Rules, PayCell[]>();

/** 그 해 규정으로 계산할 수 있는 봉급표 칸 전부(같은 칸은 하나로 모은다). 직종 순서·호봉 순서 */
export function payCells(rules: Rules): PayCell[] {
  const cached = cellCache.get(rules);
  if (cached) return cached;
  const byKey = new Map<string, PayCell>();
  for (const sel of allSelections(rules)) {
    const pay = resolveCareer(rules, sel).pay;
    if (!isAvailable(pay)) continue;
    const owner: PayCellOwner = {
      track: sel.track,
      payTable: sel.payTable,
      rank: sel.rank as RankKey,
      label: ownerLabel(rules, sel),
    };
    pay.row.forEach((amount, index) => {
      const step = index + 1;
      const key = `${pay.tableId}|${pay.column}|${step}`;
      let cell = byKey.get(key);
      if (!cell) {
        cell = {
          tableId: pay.tableId,
          annex: pay.annex,
          column: pay.column,
          step,
          amount,
          tableYear: pay.tableYear,
          confirmed: pay.confirmed,
          owners: [],
        };
        byKey.set(key, cell);
      }
      cell.owners.push(owner);
    });
  }
  const cells = [...byKey.values()];
  cellCache.set(rules, cells);
  return cells;
}

/**
 * 비교에 쓰는 선택: 봉급표를 고르지 않는 직종은 payTable 을 null 로(초안은 직종을 바꿔도 일반직 봉급표를 기억해 둔다)
 */
export function normalizeSel(rules: Rules, sel: CareerSel): CareerSel {
  const t = rules.tracks.items[sel.track];
  return (t?.payTables.length ?? 0) > 1 ? sel : { ...sel, payTable: null };
}

/** 현재 직종(과 봉급표)을 쓰는 칸을 앞으로. 칸 안에서도 현재 직종의 이름을 앞으로 */
function preferCurrent<T extends PayCell>(cells: T[], current: CareerSel | null): T[] {
  if (!current) return cells;
  const mine = (o: PayCellOwner) => o.track === current.track && o.payTable === current.payTable;
  const sorted = cells.map((c) => ({
    ...c,
    owners: [...c.owners.filter(mine), ...c.owners.filter((o) => !mine(o))],
  }));
  const rank = (c: PayCell) => (c.owners.some(mine) ? 0 : 1);
  // Array.prototype.sort 는 안정 정렬이라 같은 순위 안에서는 직종·호봉 순서가 남는다
  return sorted.sort((a, b) => rank(a) - rank(b));
}

/**
 * 넣은 본봉과 같은 금액의 칸(없으면 가장 가까운 칸). current 를 주면 그 직종의 칸·이름을 앞에 둔다.
 */
export function matchBasePay(
  rules: Rules,
  amount: number,
  current: CareerSel | null = null,
): PayMatch {
  const cells = payCells(rules);
  current = current ? normalizeSel(rules, current) : null;
  if (cells.length === 0) return { status: 'none', amount };
  const exact = cells.filter((c) => c.amount === amount);
  if (exact.length > 0) return { status: 'exact', amount, cells: preferCurrent(exact, current) };
  let best = Infinity;
  for (const c of cells) best = Math.min(best, Math.abs(amount - c.amount));
  const near = cells
    .filter((c) => Math.abs(amount - c.amount) === best)
    .map((c) => ({ ...c, diff: amount - c.amount }));
  return { status: 'near', amount, cells: preferCurrent(near, current) };
}

/**
 * [내 정보에 넣기]를 보일 호봉. 같은 금액이 있고, 그중 현재 직종·봉급표를 쓰는 칸이 딱 하나이며,
 * 그 칸이 지금 고른 계급의 칸일 때만(current 는 normalizeSel 을 거친 값) 그 호봉을 돌려준다(계급·직종은 바꾸지 않는다 — 부록 Z).
 * 이미 그 호봉이면 null(넣을 것이 없다).
 */
export function applicableStep(
  match: PayMatch,
  current: CareerSel,
  currentStep: number,
): number | null {
  if (match.status !== 'exact') return null;
  const mine = match.cells.filter((c) =>
    c.owners.some((o) => o.track === current.track && o.payTable === current.payTable),
  );
  if (mine.length !== 1) return null;
  const cell = mine[0] as PayCell;
  const at = cell.owners.some(
    (o) => o.track === current.track && o.payTable === current.payTable && o.rank === current.rank,
  );
  if (!at || cell.step === currentStep) return null;
  return cell.step;
}

/**
 * 같은 금액이 현재 직종에 있지만 지금 고른 계급과 다를 때 그 칸의 이름(안내만 — 넣지 않는다). 없으면 null
 */
export function otherRankInTrack(match: PayMatch, current: CareerSel): PayCellOwner[] {
  if (match.status !== 'exact') return [];
  const out: PayCellOwner[] = [];
  for (const c of match.cells)
    for (const o of c.owners)
      if (o.track === current.track && o.payTable === current.payTable && o.rank !== current.rank)
        out.push(o);
  return out;
}
