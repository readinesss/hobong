/**
 * '만약에' 비교(#42)의 문구. 해요체, 숫자만 말하고 좋다·나쁘다를 매기지 않는다(단정·품평 금지 — 테스트가 막는다).
 * 조사는 josa·withRo 로 고른다. 날짜는 formatLongDate·formatYearMonth 로만 찍는다.
 */
import { formatLongDate, formatNumber, josa } from './format.ts';
import { formatYearMonth } from './lifetime-copy.ts';
import type { YearMonth } from '../calc/lifetime.ts';
import type { Ymd } from '../calc/date.ts';

export const WHATIF_OPEN = '만약에 비교';
export const WHATIF_TITLE = '만약에 비교';
export const WHATIF_INTRO =
  "지금 경로와, 승진 달·퇴직 달을 바꿔 본 '만약에' 경로를 나란히 셈해요. 여기서 고른 달은 저장하지 않아요 — 닫거나 새로 고치면 사라지고, 생애 봉급 창의 퇴직 예정 달도 그대로예요.";
export const PROMOTE_LABEL = '다음 승진 달';
export const RETIRE_LABEL = '퇴직 달(임시)';
export const WHATIF_RESET = '처음 값으로';
export const WHATIF_CLOSE = '닫기';
export const BASE_LABEL = '지금 경로';
export const ALT_LABEL = '만약에 경로';
export const MONTHLY_LABEL = '승진한 달부터 월 봉급';
export const TOTAL_DIFF_LABEL = '봉급 합계(추정) 차이';
export const PAYDAYS_DIFF_LABEL = '남은 월급날 차이';
export const NO_DIFF = '차이 없음';
/** 금액 가리기 중에는 막대를 그리지 않는다(길이로 금액의 비율이 드러난다) */
export const BARS_MASKED = '금액 가리기 중이라 막대를 그리지 않았어요.';

/** 봉급표 기준 추정치·실수령액 아님·앞으로의 봉급표는 지금 표 그대로 */
export function whatIfNotice(tableYear: number): string {
  return `봉급표로 셈한 봉급만의 추정치예요. 실제로 받는 돈(실수령액)이 아니에요 — 수당·세금·기여금은 들어 있지 않아요. 앞으로의 봉급표는 지금 표(${tableYear}년 표) 그대로라고 보고 셈했어요.`;
}

/** 승진 칸 도움말: 그 달 1일에 승진한 것으로 셈한다, 고를 수 있는 범위 */
export function promoteHint(input: {
  /** 바로 위 계급 이름(공개 설정을 끄면 null) */
  toRankLabel: string | null;
  noun: string;
  minMonth: YearMonth;
  maxMonth: YearMonth;
}): string {
  const target = input.toRankLabel ?? `한 ${input.noun || '계급'} 위`;
  return `${josa(target, '으로', '로')} 그 달 1일에 승진한 것으로 셈해요. ${formatYearMonth(input.minMonth)}부터 ${formatYearMonth(input.maxMonth)}까지 고를 수 있어요. 비워 두면 승진 없이 셈해요.`;
}

/** 승진소요최저연수 때문에 첫 달이 늦춰졌을 때 한 줄 */
export function minServiceHint(months: number, date: Ymd, noun: string): string {
  const span = months % 12 === 0 ? `${months / 12}년` : `${formatNumber(months)}개월`;
  return `지금 ${noun || '계급'}의 승진소요최저연수(${span})를 채우는 날이 ${formatLongDate(date)}이에요.`;
}

/** 퇴직 칸 도움말 */
export function retireHint(baseEnd: Ymd): string {
  return `비워 두면 지금 경로와 같은 ${formatLongDate(baseEnd)}까지 셈해요. 그 달 말일까지 다니는 것으로 셈해요.`;
}

/** 승진 달 검사. 맞으면 null. '' 은 승진 없음(검사하지 않는다) */
export function checkPromoteMonth(
  month: string,
  range: { minMonth: YearMonth; maxMonth: YearMonth },
): string | null {
  if (month === '') return null;
  if (month < range.minMonth) return `${formatYearMonth(range.minMonth)}부터 고를 수 있어요.`;
  if (month > range.maxMonth)
    return `퇴직하는 달(${formatYearMonth(range.maxMonth)})까지만 고를 수 있어요.`;
  return null;
}

/** 승진 칸을 막을 때의 한 줄(규정이 꺼진 경우는 OffNote 가 사유를 보인다) */
export function promoteClosedNote(
  kind: 'noRank' | 'top' | 'toPay' | 'rules',
  noun: string,
  /** 꺼진 규정이 모두 '해당 없음'인지(아니면 '준비 중'이 섞여 있다) */
  allNone = false,
): string {
  const n = noun || '계급';
  switch (kind) {
    case 'noRank':
      return `내 정보에서 ${josa(n, '을', '를')} 고르면 승진 달을 바꿔 볼 수 있어요. 퇴직 달은 바꿔 볼 수 있어요.`;
    case 'top':
      return `바로 위 ${josa(n, '이', '가')} 없어 승진 달은 바꿔 볼 수 없어요. 퇴직 달은 바꿔 볼 수 있어요.`;
    case 'toPay':
      return `바로 위 ${n}의 봉급표를 셈하지 않아 승진 달은 바꿔 볼 수 없어요. 퇴직 달은 바꿔 볼 수 있어요.`;
    case 'rules':
      return allNone
        ? '아래 규정이 이 직종에는 해당하지 않아 승진 달은 바꿔 볼 수 없어요. 퇴직 달은 바꿔 볼 수 있어요.'
        : '아래 규정을 아직 원문으로 확인하지 못해 승진 달은 바꿔 볼 수 없어요. 퇴직 달은 바꿔 볼 수 있어요.';
  }
}

/** 두 경로를 한 줄씩: '정년퇴직일(2056년 6월 30일)까지, 승진 없이' 같은 꼴 */
export function pathLine(input: {
  end: Ymd;
  /** 승진(만약에 경로만): 달과 바로 위 계급 이름(공개 설정을 끄면 null) */
  promotion: { month: YearMonth; toRankLabel: string | null } | null;
  noun: string;
}): string {
  const until = `${formatLongDate(input.end)}까지`;
  if (!input.promotion) return `${until} · 승진 없이`;
  const target = input.promotion.toRankLabel ?? `한 ${input.noun || '계급'} 위`;
  return `${until} · ${formatYearMonth(input.promotion.month)}에 ${target} 승진`;
}

/** 호봉 바뀜: '9급 6호봉 → 8급 5호봉'(공개 설정을 끄면 계급 이름을 뺀다) */
export function stepChange(
  from: { rank: string | null; step: number },
  to: { rank: string | null; step: number },
): string {
  const one = (r: string | null, s: number) => (r ? `${r} ${s}호봉` : `${s}호봉`);
  return `${one(from.rank, from.step)} → ${one(to.rank, to.step)}`;
}

/** 월급날 수 차이: '+12번'·'−66번'·'차이 없음' */
export function countDiff(n: number): string {
  if (n === 0) return NO_DIFF;
  return `${n > 0 ? '+' : '−'}${formatNumber(Math.abs(n))}번`;
}

/** 금액 차이의 부호(Money 의 sign 에 넘긴다. 금액은 절댓값으로) */
export function signOf(n: number): string {
  return n > 0 ? '+' : n < 0 ? '−' : '';
}

/** 승진한 계급의 계급정년으로 끝나는 날이 달라졌을 때 */
export function promotedRetirementNote(input: {
  baseEnd: Ymd;
  altEnd: Ymd;
  toRankLabel: string | null;
  noun: string;
}): string {
  const who = input.toRankLabel ?? `승진한 ${input.noun || '계급'}`;
  return `만약에 경로는 ${who}의 계급정년과 연령정년 가운데 이른 날(${formatLongDate(input.altEnd)})까지 셈했어요. 지금 경로는 ${formatLongDate(input.baseEnd)}까지예요.`;
}

/** 고른 퇴직 달이 승진한 계급의 계급정년 퇴직일보다 뒤일 때 */
export function beyondPromotedRankLimit(date: Ymd): string {
  return `고른 퇴직 달이 승진한 뒤의 계급정년 퇴직일(${formatLongDate(date)})보다 뒤예요. 계급정년의 예외는 넣지 않고 고른 달까지 셈했어요.`;
}

/** 셈한 방법(접어 둔다) */
export const WHATIF_HOW_SUMMARY = '어떻게 셈했나요';
export function whatIfAssumptions(input: {
  promotedFromMaxStep: boolean;
  /**
   * 승진 시 호봉의 근거('공무원보수규정 제11조제1항·제2항, 별표 28 가목'). 직종 해석 결과의 근거에서 읽어 넘긴다
   * (조문을 문구에 손으로 적지 않는다 — 지방 일반직은 지방공무원 보수규정이다). 승진 칸이 막혀 있으면 null
   */
  promotionCite: string | null;
  /** 규정 데이터의 승진 시 호봉 설명(반영하지 않은 것 포함). 없으면 null */
  promotionNote: string | null;
}): string[] {
  const out: string[] = [];
  if (input.promotionCite) {
    out.push(
      `승진은 고른 달 1일에 한 것으로 보고, 승진 후 호봉은 ${input.promotionCite}에 따라 정했어요.`,
    );
    if (input.promotionNote) out.push(input.promotionNote);
    out.push(
      '승진한 뒤에도 정기승급일은 지금 주기 그대로라고 봤어요(승진 전에 채운 기간을 다음 승급에 이어 셈해요). 최저·최고호봉에서 승진할 때의 잔여기간 셈 같은 예외는 넣지 않았어요.',
    );
  }
  out.push(
    '생애 봉급과 같은 방법(달 가운데의 승급·승진은 그 달 일수로 일할)으로 승진 전 구간과 승진 뒤 구간을 따로 셈해 더했어요.',
    '퇴직 달은 그 달 말일까지 다니는 것으로 셈했어요.',
  );
  if (input.promotedFromMaxStep)
    out.push(
      '고른 달에 지금 호봉이 최고호봉이에요. 최고호봉에서 승진할 때의 잔여기간 셈은 넣지 않았어요.',
    );
  return out;
}

/** 낭독용 한 줄 요약(aria-live). 금액 가리기 중이면 금액을 말하지 않는다 */
export function spokenWhatIf(input: {
  masked: boolean;
  /** 금액 차이(원). 0 이면 '없어요' */
  totalDiff: number;
  /** 화면과 같은 꼴의 금액 차이 글('+약 8,686만 원') */
  totalDiffText: string;
  paydaysDiff: number;
}): string {
  const pay =
    input.paydaysDiff === 0
      ? '남은 월급날은 차이가 없어요.'
      : `남은 월급날 차이는 ${countDiff(input.paydaysDiff)}이에요.`;
  if (input.masked) return `만약에 경로를 다시 셈했어요. ${pay}`;
  const money =
    input.totalDiff === 0
      ? '봉급 합계는 차이가 없고,'
      : `봉급 합계 차이는 ${input.totalDiffText}이고,`;
  return `만약에 경로를 다시 셈했어요. ${money} ${pay}`;
}
