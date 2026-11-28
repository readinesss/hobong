/**
 * 임용 전 군 복무(#34) 화면 문구. 계산은 calc/initial-step.ts·calc/career-span.ts 가 하고, 여기서는 결과를 글로 옮긴다.
 * 직종을 가르지 않는다 — 규정 데이터(CareerRules.priorService)의 kinds·excludedKinds·근거로 ✓·✗·준비 중을 만든다.
 *
 * 개인정보: 군 복무 기간과 '군'이라는 말은 설정 '내 정보'(입력 칸·도우미)에서만 쓴다. 홈의 한 줄(homeStepWhy)은
 * 기간도 '군'도 쓰지 않는다. 카드·결산 카드·공유 문구는 이 파일을 쓰지 않는다(v7-scope.test).
 */
import { completedYears, type Ymd } from '../calc/date.ts';
import { creditStatus, priorSpan, type CreditStatus } from '../calc/career-span.ts';
import {
  estimateInitialStep,
  REASON_SPECIAL,
  type InitialStepResult,
} from '../calc/initial-step.ts';
import type { CareerRules } from '../rules/career.ts';
import { isAvailable, type Rules, type SourceRef } from '../rules/types.ts';
import type { PriorService, PriorServiceKind } from '../store/schema.ts';
import { formatSpan } from './format.ts';

/** 복무 형태의 화면 이름(저장 형식의 닫힌 목록 순서) */
export const PRIOR_KIND_LABEL: Record<PriorServiceKind, string> = {
  enlisted: '현역병·상근예비역',
  alternative: '사회복무요원·대체복무요원',
  conversion: '의무경찰·경비교도',
  cadre: '부사관·장교',
  special: '산업기능요원·전문연구요원 등',
};

/** '1년 9개월', '1년 9개월 3일' */
export function priorDurationText(prior: PriorService): string {
  return formatSpan(priorSpan(prior));
}

/** 설정 '내 정보'의 한 줄: '현역병·상근예비역 · 1년 9개월' */
export function priorSummary(prior: PriorService): string {
  return `${PRIOR_KIND_LABEL[prior.kind]} · ${priorDurationText(prior)}`;
}

/** 근거 조문을 '공무원연금법 제25조…' 꼴로 */
export function citeOf(rules: Rules, source: SourceRef): string {
  return `${rules.laws[source.law]?.name ?? source.law} ${source.article}`;
}

/** 근거와 첫 번째 함께 보는 근거('공무원연금법 제25조… · 국가공무원 복무규정 제15조제2항…') */
function citesOf(rules: Rules, source: SourceRef): string {
  const also = source.also?.[0];
  return also ? `${citeOf(rules, source)} · ${citeOf(rules, also)}` : citeOf(rules, source);
}

/** 임용일로만 센 어림(군 복무·경력 없이). 승진했으면 stepToday 가 null */
export function hireOnlyEstimate(
  c: CareerRules,
  hireDate: Ymd,
  rankDate: Ymd,
  today: Ymd,
): InitialStepResult {
  return estimateInitialStep(c, { hireDate, rankDate, prior: null }, today);
}

/**
 * 홈 성장 창의 한 줄(묶음 4). 군 복무를 넣었고 그 형태가 호봉 어림에 쓰이며, 승진하지 않았고, 지금 호봉이
 * 임용일로만 센 호봉보다 높을 때만. 기간과 '군'이라는 말은 쓰지 않는다(홈은 어깨 너머로 보이거나 캡처되기 쉽다)
 */
export function homeStepWhy(
  c: CareerRules,
  profile: { hireDate: Ymd; rankDate: Ymd; priorService: PriorService | null },
  step: number,
  today: Ymd,
): string | null {
  if (!profile.priorService || today < profile.hireDate) return null;
  const withPrior = estimateInitialStep(
    c,
    { hireDate: profile.hireDate, rankDate: profile.rankDate, prior: profile.priorService },
    today,
  );
  if (withPrior.status !== 'ok' || withPrior.stepToday === null) return null;
  const plain = hireOnlyEstimate(c, profile.hireDate, profile.rankDate, today);
  if (plain.status !== 'ok' || plain.stepToday === null || step <= plain.stepToday) return null;
  const years = completedYears(profile.hireDate, today) + 1;
  return `임용 ${years}년 차인데 ${step}호봉인 까닭 · 임용 전 경력이 호봉에 들어갔을 거예요(임용일로만 세면 ${plain.stepToday}호봉).`;
}

export type UsageStatus = CreditStatus | 'none';
export interface UsageRow {
  key: 'initialStep' | 'leave' | 'diligence' | 'promotion';
  label: string;
  status: UsageStatus;
  text: string;
}

/**
 * '이 기간을 어디에 쓰나요?'의 줄(내 정보). ✓(applies)·✗(excluded)·준비 중(pending)은 규정 데이터에서 만든다.
 * 'none' 은 이 앱이 넣지 않는 것(승진소요최저연수 등 — 지금처럼 현 계급 임용일부터 센다)
 */
export function priorUsage(rules: Rules, c: CareerRules, kind: PriorServiceKind): UsageRow[] {
  const rows: UsageRow[] = [];
  const init = c.priorService.initialStep;
  if (!isAvailable(init))
    rows.push({ key: 'initialStep', label: '호봉 어림', status: 'pending', text: init.reason });
  else if (init.mandatoryKinds.includes(kind))
    rows.push({
      key: 'initialStep',
      label: '호봉 어림',
      status: 'applies',
      text: `의무복무기간은 ${Math.floor(init.mandatoryCapMonths / 12)}년까지 임용 계급의 경력으로 세요.`,
    });
  else if (init.lowestRankKinds.includes(kind))
    rows.push({
      key: 'initialStep',
      label: '호봉 어림',
      status: 'applies',
      text: '가장 낮은 계급으로 임용됐을 때만 셈해요. 그 밖에는 준비 중이에요.',
    });
  else
    rows.push({ key: 'initialStep', label: '호봉 어림', status: 'pending', text: REASON_SPECIAL });

  const leave = c.priorService.leaveCredit;
  const leaveStatus = creditStatus(leave, kind);
  rows.push({
    key: 'leave',
    label: '연가 일수·연가 미리 쓰기·장기재직휴가',
    status: leaveStatus,
    text: !isAvailable(leave)
      ? leave.reason
      : leaveStatus === 'applies'
        ? `임용 ${leave.startsAfterMonths ?? 0}개월이 되는 날부터 재직기간에 더해요(${citeOf(rules, leave.source)}).`
        : leaveStatus === 'excluded'
          ? `근거: ${citesOf(rules, leave.source)}`
          : '이 복무가 연가 재직기간에 들어가는지 원문으로 확인하지 못했어요.',
  });

  const dil = c.priorService.diligenceCredit;
  const dilStatus = creditStatus(dil, kind);
  rows.push({
    key: 'diligence',
    label: '정근수당 지급률',
    status: dilStatus,
    text: !isAvailable(dil)
      ? dil.reason
      : dilStatus === 'applies'
        ? `근무연수에 더해요. 지급 대상과 기간 비례는 임용일로 세요(${citeOf(rules, dil.source)}).`
        : dilStatus === 'excluded'
          ? `근거: ${citesOf(rules, dil.source)}`
          : `이 복무를 근무연수에 넣는지 ${citeOf(rules, dil.source)}의 기준을 확인하지 못했어요.`,
  });

  if (isAvailable(c.minService))
    rows.push({
      key: 'promotion',
      label: '승진소요최저연수·근속승진·대우공무원',
      status: kind === 'cadre' ? 'pending' : 'none',
      text:
        kind === 'cadre'
          ? '부사관·장교 경력을 넣는 기준은 아직 원문으로 확인하지 못했어요. 지금처럼 현 계급 임용일부터 세요.'
          : '지금처럼 현 계급 임용일부터 세요.',
    });
  return rows;
}

/** 연가 쪽 크레딧이 이 형태에서 '준비 중'인지(연가 화면이 숫자 없이 한 줄로 알린다) */
export function leaveCreditPending(c: CareerRules, prior: PriorService | null): boolean {
  return prior !== null && creditStatus(c.priorService.leaveCredit, prior.kind) === 'pending';
}

/** 정근수당 쪽 크레딧이 이 형태에서 '준비 중'인지 */
export function diligenceCreditPending(c: CareerRules, prior: PriorService | null): boolean {
  return prior !== null && creditStatus(c.priorService.diligenceCredit, prior.kind) === 'pending';
}

/**
 * 내 정보 호봉 칸 아래의 한 줄(묶음 4). 승진했으면 보이지 않는다(승진할 때 1호봉씩 줄어 '임용일로만 센 호봉'이
 * 비교 기준이 되지 못한다).
 * - 군 복무를 넣었고 넣은 호봉이 그 어림과 다르면: 도우미 어림을 알리고 인사기록이 기준이라고 말한다.
 * - 군 복무를 넣지 않았고 넣은 호봉이 임용일로만 센 호봉보다 높으면: '임용 전 군 복무'를 넣어 보라고 권한다.
 */
export function formStepNote(
  step: number,
  prior: PriorService | null,
  priorEstimate: InitialStepResult | null,
  hireOnly: InitialStepResult | null,
): string | null {
  if (prior) {
    if (!priorEstimate || priorEstimate.status !== 'ok' || priorEstimate.stepToday === null)
      return null;
    if (step === priorEstimate.stepToday) return null;
    return `도우미 어림은 ${priorEstimate.stepToday}호봉이에요. 인사기록이 기준이니 맞게 넣었다면 그대로 두세요.`;
  }
  if (!hireOnly || hireOnly.status !== 'ok' || hireOnly.stepToday === null) return null;
  if (step <= hireOnly.stepToday) return null;
  return `임용일로만 세면 ${hireOnly.stepToday}호봉이에요. 군 복무가 있었다면 '임용 전 군 복무'를 넣어 보세요. 연가·정근수당 계산에도 쓰여요.`;
}
