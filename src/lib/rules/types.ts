/**
 * 규정 데이터(data/<연도>.json)의 형식.
 * 값은 코드에 두지 않는다. 법령이 바뀌면 데이터 파일만 고친다.
 */

import type { PriorServiceKind } from '../store/schema.ts';
export type { PriorServiceKind };

export type GradeKey = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';

/** 직종(닫힌 목록). 저장 형식 검증이 규정 데이터에 기대지 않도록 코드에 둔다 */
export type TrackId =
  | 'general'
  | 'localGeneral'
  | 'police'
  | 'coastGuard'
  | 'fire'
  | 'teacher'
  | 'foreign'
  | 'militaryCivil'
  | 'otherSpecial';
export const TRACK_IDS: readonly TrackId[] = [
  'general',
  'localGeneral',
  'police',
  'coastGuard',
  'fire',
  'teacher',
  'foreign',
  'militaryCivil',
  'otherSpecial',
];
/** 봉급표(공무원보수규정 별표). table3 은 기본 구역 salary 에 있다 */
export type PayTableId = 'table3' | 'table4' | 'table8' | 'table10' | 'table11';
export const PAY_TABLE_IDS: readonly PayTableId[] = [
  'table3',
  'table4',
  'table8',
  'table10',
  'table11',
];
/** 기본 구역(salary)이 아닌, payTables 구역에 있는 봉급표 */
export type ExtraPayTableId = Exclude<PayTableId, 'table3'>;
export const EXTRA_PAY_TABLE_IDS: readonly ExtraPayTableId[] = [
  'table4',
  'table8',
  'table10',
  'table11',
];
export type LadderId = 'general' | 'postal' | 'police' | 'fire' | 'teacher' | 'foreign';
/** 계급 사다리 안의 계급 키. 일반직 '9'~'1', 경찰 '순경' 등 */
export type RankKey = string;

/** 항목마다 붙는 근거 */
export interface SourceRef {
  /** laws 레지스트리의 키 */
  law: string;
  /** 조항·별표 */
  article: string;
  /** 해당 조항·별표의 최종 개정일(YYYY-MM-DD) */
  revised?: string;
  /** docs/sources/<연도>/ 아래 발췌본 파일 이름 */
  snapshot?: string;
  /** 해석, 반영하지 않은 예외 등 */
  note?: string;
  /** 함께 근거가 되는 다른 법령·예규(예: 규정의 조항을 예규가 구체화한 경우) */
  also?: { law: string; article: string; snapshot?: string }[];
}

export interface LawInfo {
  name: string;
  /** 확인한 법령(버전)의 시행일 */
  effective: string;
  /** 공포번호·공포일 */
  promulgation: string;
  url: string;
}

/** 정년에 이른 달 → 퇴직일 */
export interface RetirementPeriod {
  fromMonth: number;
  toMonth: number;
  retireMonth: number;
  /** 'last' = 그 달 말일(교원 2월 말일) */
  retireDay: number | 'last';
  /** 정년에 이른 해 기준 몇 해 뒤인지(교원 9~12월 → 다음 해 2월). 없으면 0 */
  yearOffset?: 0 | 1;
}

export interface RetirementRules {
  age: number;
  periods: RetirementPeriod[];
  /** 계급정년(경찰·소방). 현 계급 임용일부터 N년 */
  rankLimit?: { yearsByRank: Partial<Record<RankKey, number>>; source: SourceRef };
  source: SourceRef;
}

/** monthsByGrade 의 키는 계급 사다리의 계급 키(일반직 '9'~'1', 경찰 '순경' 등) */
export interface ProbationRules {
  monthsByGrade: Partial<Record<RankKey, number>>;
  source: SourceRef;
}

export interface SalaryRules {
  currency: 'KRW';
  period: 'month';
  /** 직급 → 호봉(1부터)별 월 봉급 */
  table: Record<GradeKey, number[]>;
  source: SourceRef;
  /**
   * 봉급 계산의 근거 조문(생애 봉급의 '어떻게 셈했나요'): 달 가운데 임용·승급한 달의 일할계산(prorate),
   * 5년 이상 근속한 공무원이 달 가운데 면직한 달의 봉급(leaving). 숫자는 없고 문구의 근거만 둔다
   */
  calc: PayCalcSources;
}

export interface PayCalcSources {
  prorate: SourceRef;
  leaving: SourceRef;
}

export interface StepRaiseRules {
  periodMonths: number;
  dayOfMonth: number;
  source: SourceRef;
}

export interface PromotionStepRules {
  subtract: number;
  minStep: number;
  /** 승진 후 계급에 그 호봉이 없으면 그 계급의 최고호봉으로 한다(별표 28 비고 1) */
  capAtMaxStep: boolean;
  source: SourceRef;
}

export interface PaydayRules {
  options: { day: number; orgs: string }[];
  defaultDay: number;
  shift: 'previous-day-if-saturday-or-holiday';
  source: SourceRef;
}

export interface WorkHoursRules {
  start: string;
  end: string;
  lunchStart: string;
  lunchEnd: string;
  weeklyHours: number;
  source: SourceRef;
}

export interface MonthTier {
  fromMonths: number;
  /** null이면 상한 없음 */
  toMonths: number | null;
  days: number;
  label?: string;
}

export interface YearTier {
  fromYears: number;
  toYears: number | null;
  days: number;
}

/** 장기재직휴가 구간 */
export interface LongLeaveTier extends YearTier {
  /** 이 구간의 휴가가 생긴 날(조항 시행일). 그 전에는 없던 휴가다 */
  effective: string;
  /**
   * 부칙의 사용 특례: 시행 당시 재직기간이 fromYears 이상(이 구간 상한 미만)이던 사람은
   * 구간 상한을 넘겨도 until 까지 쓸 수 있다.
   */
  grace?: { fromYears: number; until: string };
}

/**
 * 연가 일수를 셀 재직기간의 기준일.
 * - 'day-before-use': 연가 사용 직전일(국가 복무 예규). 연도 중 구간이 바뀌면 그날부터 늘어난 일수를 쓴다.
 * - 'year-start': 그해 처음 연가가 생기는 날(보통 1월 1일, 임용한 해는 재직 1개월이 되는 날)의 재직기간으로 센 일수만
 *   쓴다. 기준일을 원문으로 확인하지 못한 직종(지방 일반직)에서, 그 뒤 구간이 바뀌는 날은 숫자 없이 '준비 중'으로 알린다.
 */
export type TenureBasis = 'day-before-use' | 'year-start';

/**
 * 연가 단위. halfDayHours 가 null 이면 반일 연가 단위를 원문으로 확인하지 못했다(새 반일 기록을 받지 않는다).
 * 기본 구역(국가)은 늘 숫자다(LeaveRules['units']). null 은 직종의 덮어쓰기(TrackRules.leaveUnits)에만 쓴다.
 */
export interface LeaveUnitsRules {
  hoursPerDay: number;
  halfDayHours: number | null;
  source: SourceRef;
}

export interface LeaveRules {
  annual: { tiers: MonthTier[]; tenureBasis: TenureBasis; source: SourceRef };
  units: LeaveUnitsRules & { halfDayHours: number };
  firstYear: { minDaysForMonth: number; rounding: 'half-up'; source: SourceRef };
  advance: { tiers: MonthTier[]; source: SourceRef };
  compensation: LeaveCompensationRules;
  /** 연가 저축(#33). 직종의 덮어쓰기(leaveSaving)로 끄거나 다른 근거로 바꿀 수 있다 */
  saving: LeaveSavingRules;
  longService: { tiers: LongLeaveTier[]; source: SourceRef };
}

/**
 * 연가보상비(수당규정 제18조의5, 복무규정 제16조제5항, 공무원보수 등의 업무지침 제7장 Ⅶ. 3.).
 * 금액 = 월봉급액 × rate × 일수 ÷ divisor 를 원 미만 버린 뒤 roundTo 원 미만 버림(일수까지 곱한 뒤 한 번 버린다)
 */
export interface LeaveCompensationRules {
  rate: number;
  divisor: number;
  /** 연가보상비를 지급할 수 있는 연가대상 일수의 상한(20일) */
  maxDays: number;
  /** 끝수 처리 단위(원). 국가가 지급하면 국고금 관리법 제47조제1항 '10원 미만의 끝수는 계산하지 아니하고' */
  roundTo: number;
  /**
   * 6월 30일 기준 연가보상비(제18조의5제3항제1호): 그날 남은 연가가 minRemainingDays 일 이상이면 days 일분.
   * optional: 기관이 6월 30일 기준을 하지 않고 12월 31일 기준으로 한 번만 줄 수 있다(업무지침 가.4))
   */
  midYear: {
    month: number;
    day: number;
    minRemainingDays: number;
    days: number;
    optional: boolean;
  };
  /** 연도 중 퇴직(제18조의5제4항): 6월 30일 이전에 퇴직하면 보상일수는 beforeJulyMaxDays 일 이내 */
  retire: { beforeJulyMaxDays: number };
  /**
   * 보상 일수와 지급 여부가 무엇에 따라 달라지는지(연가 화면 문장 '…는 ○○에 따라 달라요'의 ○○).
   * 국가 '권장연가 등 기관 방침'(복무규정 제16조의2), 지방 '소속 지방자치단체의 조례와 예산'(수당규정 제18조의5제1항)
   */
  payCondition: string;
  source: SourceRef;
}

/**
 * 연가 저축(국가: 복무규정 제16조의3·제11조제4항, 예규 제8장 4. 가. (6)·(9)·(10). 지방: 지방공무원 복무규정 제7조의10·제7조제4항).
 * null 인 칸은 그 직종의 원문으로 확인하지 못한 것이다(준비 중 — 다른 직종의 값으로 대신하지 않는다).
 * 저축연가 통장·연말 정리(calc/leave-bank.ts)가 이 값으로 셈한다.
 */
export interface LeaveSavingRules {
  /** 연말 저축·처음 잔액을 쓰기 시작하는 때: 'nextYear' = 저축한 해의 다음 해 1월 1일 */
  availableFrom: 'nextYear' | null;
  /** 시간외근무를 바꾼 연가를 쓰기 시작하는 때: 'nextMonth' = 저축한 달의 다음 달 1일 */
  overtimeAvailableFrom: 'nextMonth' | null;
  /** 쓰는 순서: 'oldest-first' = 먼저 저축한 것부터 */
  order: 'oldest-first' | null;
  /** 8시간 미만의 끝자리 연가는 저절로 이월·저축된다(퇴직하는 해는 예외 — 국가 예규) */
  autoCarryUnderDay: boolean | null;
  /** 저축연가의 소멸: 'never' = 소멸시효 없음(2024. 7. 2. 폐지) */
  expires: 'never' | null;
  /** 저축연가에 연가보상비를 주는지(정해진 몇 가지 예외는 셈하지 않는다) */
  compensated: boolean;
  /** 권장 연가(최소 일수, 공지 기한 'MM-DD'). 화면 안내와 입력 하한에만 쓴다 */
  recommended: { minDays: number; noticeBy: string } | null;
  /**
   * 연가보상비를 받지 못한 연가 일수가 남으면 다음 해 연가 1일 가산(국가 복무규정 제15조제3항제2호)을
   * 예규 (2)(나)·(다)의 판정(한도를 넘는 미사용·미저축 1일 이상, 1월 2일 이후 임용한 해 제외)으로 힌트만 보인다.
   * null 이면 그 판정을 그 직종의 원문으로 확인하지 못했다(힌트 없이 '준비 중')
   */
  uncompensatedBonus: { source: SourceRef } | null;
  source: SourceRef;
}

/** monthsByGrade 의 키는 계급 사다리의 계급 키(일반직 '9'~'1', 경찰 '순경' 등) */
export interface PromotionRules {
  minService: { monthsByGrade: Partial<Record<RankKey, number>>; source: SourceRef };
  longService: {
    monthsByGrade: Partial<Record<RankKey, number>>;
    /** null 이면 '기간 도달 전 심사' 규정이 없다(경찰) */
    reviewLeadDays: number | null;
    /** 인원 제한이 걸리는 목표 계급(일반직 '6', 경찰 '경감', 소방 '소방경') */
    quotaTo: RankKey | null;
    quotaNote: string;
    /**
     * 근속승진이 '할 수 있다' 규정이라 요건일이 곧 승진일이 아님을 일정에 덧붙이는 문구
     * (경찰공무원법 제16조제1항, 소방공무원법 제15조제1항). 없으면 덧붙이지 않는다
     */
    discretionNote?: string;
    /** 일정 문구의 명부 이름(원문 글자 그대로: 국가 '승진후보자명부', 지방 '승진후보자 명부'). 없으면 '명부' */
    rosterName?: string;
    source: SourceRef;
  };
  seniorTreatment: {
    monthsByGrade: Partial<Record<RankKey, number>>;
    appointDayOfMonth: number;
    source: SourceRef;
  };
}

export interface PositionAllowanceRules {
  amountByGrade: Partial<Record<RankKey, number>>;
  source: SourceRef;
}

export interface AllowanceRules {
  seniorTreatment: { rate: number; source: SourceRef };
  diligence: {
    payMonths: number[];
    periodMonths: number;
    /** 지급대상기간 중 봉급이 지급된 기간이 이 개월 수 이상이어야 받는다 */
    minMonthsToQualify: number;
    minDaysForMonth: number;
    /** underYears가 null이면 그 이상 전부 */
    tiers: { underYears: number | null; rate: number }[];
    source: SourceRef;
  };
  diligenceExtra: {
    tiers: { underYears: number | null; amount: number }[];
    additional: { fromYears: number; toYears: number | null; amount: number }[];
    source: SourceRef;
  };
  holidayBonus: { rate: number; basisTags: string[]; source: SourceRef };
  meal: { amount: number; source: SourceRef };
  position: PositionAllowanceRules;
}

export interface Holiday {
  /** YYYY-MM-DD */
  date: string;
  name: string;
  /** 명절휴가비 기준일 등 계산에 쓰는 표지 */
  tag?: string;
}

export interface HolidayRules {
  items: Holiday[];
  source: SourceRef;
}

/** 공무원보수규정 별표 4·8·10·11 봉급표 하나 */
export interface PayTableRules {
  /** '별표 10' */
  annex: string;
  title: string;
  /** 원문 열 순서 */
  columns: { key: string; label: string }[];
  /** 열 키 → 호봉(1부터)별 월 봉급 */
  table: Record<string, number[]>;
  /**
   * 최고호봉 뒤의 근속가봉(공무원보수규정 제30조의2). 금액이 원문에 정해진 봉급표에만 둔다(지금은 별표 11).
   * 계산에는 쓰지 않는다 — '생애 봉급' 창이 "근속가봉은 넣지 않았어요"를 이 표의 사용자에게만 밝히는 데 쓴다(#30)
   */
  longServiceAddOn?: LongServiceAddOn;
  source: SourceRef;
}
/** 근속가봉: 승급기간을 넘길 때마다 더할 수 있는 금액(원)과 가산 횟수의 상한 */
export interface LongServiceAddOn {
  amount: number;
  maxCount: number;
  source: SourceRef;
}
export interface PayTablesSection {
  items: Partial<Record<ExtraPayTableId, PayTableRules>>;
}

export interface LadderRank {
  key: RankKey;
  label: string;
  /** 이 계급이 쓰는 봉급표 열의 키. null 이면 봉급표에 열이 없다 */
  payColumn: string | null;
  /** false 면 사용자가 고를 수 없다(봉급표 열 없음 등) */
  selectable?: boolean;
  /** true 면 화면에 계급 이름을 쓰지 않는다(교원) */
  hideLabel?: boolean;
  note?: string;
}
/** 계급 사다리: 낮은 계급 → 높은 계급 */
export interface Ladder {
  noun: '직급' | '계급' | '직무등급' | null;
  ranks: LadderRank[];
  source: SourceRef;
}

/**
 * 꺼진 항목: pending(원문 미확인) · none(그 직종에 해당 없음) · external(조례 등 다른 규정)
 * · input(규정 데이터가 아니라 사용자 입력이 모자람: 계급을 고르지 않았거나 목록에 없음. 코드에서만 만든다)
 */
export type UnavailableStatus = 'pending' | 'none' | 'external' | 'input';
export interface Unavailable {
  status: UnavailableStatus;
  reason: string;
}
export type Avail<T> = T | Unavailable;
export function isAvailable<T extends object>(v: Avail<T>): v is T {
  return !('status' in v && typeof (v as { status?: unknown }).status === 'string');
}

/** 직종별로 덮어쓰거나 끌 수 있는 규정 항목 */
export type FeatureKey =
  | 'stepRaise'
  | 'promotionStep'
  | 'retirement'
  | 'probation'
  | 'minService'
  | 'longService'
  | 'seniorTreatment'
  | 'leaveAnnual'
  | 'leaveAdvance'
  | 'leaveCompensation'
  | 'leaveLongService'
  | 'leaveSaving'
  | 'diligence'
  | 'holidayBonus'
  | 'seniorAllowance'
  | 'positionAllowance'
  | 'initialStep'
  | 'leaveCredit'
  | 'diligenceCredit';
export const FEATURE_KEYS: readonly FeatureKey[] = [
  'stepRaise',
  'promotionStep',
  'retirement',
  'probation',
  'minService',
  'longService',
  'seniorTreatment',
  'leaveAnnual',
  'leaveAdvance',
  'leaveCompensation',
  'leaveLongService',
  'leaveSaving',
  'diligence',
  'holidayBonus',
  'seniorAllowance',
  'positionAllowance',
  'initialStep',
  'leaveCredit',
  'diligenceCredit',
];

/**
 * 임용 전 군 복무로 초임호봉을 어림하는 규칙(#34 — 공무원보수규정 제8조, 별표 15 제1호, 별표 16 제1호가목).
 * 도우미가 '어림'으로만 쓴다(저장된 호봉을 바꾸지 않는다).
 */
export interface InitialStepRules {
  /** 의무복무기간으로 보아 임용 계급 근무연수로 세는 형태(별표 15 제1호 나목 2)) */
  mandatoryKinds: PriorServiceKind[];
  /** 의무복무기간 상한(개월, 별표 15 비고 '3년을 초과하는 경우에는 3년') */
  mandatoryCapMonths: number;
  /** 사다리의 가장 낮은 계급으로 임용됐을 때만 전부 세는 형태(부사관·장교 — 높은 계급의 경력은 임용 계급의 경력) */
  lowestRankKinds: PriorServiceKind[];
  /** 이 날 전에 임용된 사람은 그때의 규정을 확인하지 못해 어림하지 않는다 */
  minHireDate: string;
  source: SourceRef;
}

/**
 * 임용 전 군 복무를 재직기간·근무연수에 더하는 규칙(#34). kinds 는 더하는 형태, excludedKinds 는 원문으로 확인된
 * 미산입('들어가지 않아요'). 두 목록에 모두 없는 형태는 '준비 중'(빼지도 더하지도 않고 사유를 보인다)
 */
export interface ServiceCreditRule {
  kinds: PriorServiceKind[];
  excludedKinds: PriorServiceKind[];
  /** 임용일부터 센 재직이 이 개월 수가 되기 전에는 크레딧을 더하지 않는다(연가 — 처음 연가가 생기는 날은 그대로) */
  startsAfterMonths?: number;
  source: SourceRef;
}

/** 임용 전 군 복무 경력 구역(#34). 기본 구역(일반직 값) */
export interface PriorServiceRules {
  initialStep: InitialStepRules;
  leaveCredit: ServiceCreditRule;
  diligenceCredit: ServiceCreditRule;
}

export interface DiligenceRules {
  diligence: AllowanceRules['diligence'];
  extra: AllowanceRules['diligenceExtra'];
}

export interface CareerOverrides {
  ladder?: LadderId | null;
  stepRaise?: Avail<StepRaiseRules>;
  promotionStep?: Avail<PromotionStepRules>;
  retirement?: Avail<RetirementRules>;
  probation?: Avail<ProbationRules>;
  minService?: Avail<PromotionRules['minService']>;
  longService?: Avail<PromotionRules['longService']>;
  seniorTreatment?: Avail<PromotionRules['seniorTreatment']>;
  leaveAnnual?: Avail<LeaveRules['annual']>;
  leaveAdvance?: Avail<LeaveRules['advance']>;
  leaveCompensation?: Avail<LeaveRules['compensation']>;
  leaveLongService?: Avail<LeaveRules['longService']>;
  leaveSaving?: Avail<LeaveRules['saving']>;
  diligence?: Avail<DiligenceRules>;
  holidayBonus?: Avail<AllowanceRules['holidayBonus']>;
  seniorAllowance?: Avail<AllowanceRules['seniorTreatment']>;
  positionAllowance?: Avail<PositionAllowanceRules>;
  initialStep?: Avail<InitialStepRules>;
  leaveCredit?: Avail<ServiceCreditRule>;
  diligenceCredit?: Avail<ServiceCreditRule>;
}

/**
 * 연가 화면 문구(교원: 나이스, 저축·이월 없음). 없으면 기본(e-사람 등, 저축·이월 있음).
 * savingCarryOver 는 연가 저축 항목(leaveSaving)과 어긋나지 않아야 한다(false ⇔ leaveSaving 이 '해당 없음' — 테스트가 본다)
 */
export interface LeaveScreenRules {
  recordSystem: string;
  savingCarryOver: boolean;
  source: SourceRef;
}

/**
 * 연가보상비 어림 창의 끝수 처리 각주(#33). 지방자치단체가 보수를 지급할 수 있는 직종(시·도 소속 소방, 지방 일반직)에만 둔다:
 * 지방회계법 제55조는 10원 미만 버림을 '할 수 있다'로 둔다. 화면은 직종 이름이 아니라 이 칸이 있는지만 본다
 */
export interface CompRoundingNote {
  text: string;
  source: SourceRef;
}

/** 직렬 표: 국가(공무원임용령 별표 1·2) · 지방(지방공무원 임용령 별표 1) */
export type SeriesScope = 'national' | 'local';

export interface TrackRules extends CareerOverrides {
  label: string;
  /**
   * 이 직종이 연도 파일의 적용 대상(target, '국가공무원')과 다른 공무원이면 그 이름('지방공무원').
   * 꼬리말·설정의 '적용 대상'에 쓴다. 없으면 연도 파일의 target
   */
  target?: string;
  /** 직종 고르기 옆 표시에만 쓴다. 계산은 항목별 해석 결과만 본다 */
  status: 'ready' | 'partial' | 'pending';
  scope: string;
  /** 고를 수 있는 봉급표(일반직만 여럿). 첫째가 기본 */
  payTables: PayTableId[];
  source?: SourceRef;
  /**
   * 직렬 고르기를 보일지와 어느 직렬 표인지. 없으면 직렬을 묻지 않는다.
   * 화면은 직종 id 가 아니라 이 값을 본다(일반직 national, 지방 일반직 local)
   */
  seriesScope?: SeriesScope;
  /**
   * 월급날. options 가 있으면 이 직종의 선택지(지방 일반직 20일·17일)이고, 없으면 기본 구역(별표 30)의 선택지를 쓴다.
   * source 는 기본 구역과 다른 근거(지방공무원 보수규정 제19조)일 때만 둔다
   */
  payday: {
    defaultDay: number;
    note: string;
    options?: PaydayRules['options'];
    source?: SourceRef;
  };
  /** 덮어쓰지 않고 기본 구역(일반직 값)을 그대로 쓰는 근거 */
  applies?: Partial<Record<FeatureKey, SourceRef>>;
  byPayTable?: Partial<Record<PayTableId, CareerOverrides>>;
  /** 명시하지 않은 항목이 자동으로 pending 이 될 때 보여 줄 사유 */
  pendingReason?: string;
  workHoursNote?: string;
  leaveNote?: string;
  leaveScreen?: LeaveScreenRules;
  /** 연가보상비의 끝수 처리가 기관에 따라 다를 수 있을 때의 각주(지방회계법 제55조) */
  compRoundingNote?: CompRoundingNote;
  /** 연가 단위를 기본 구역과 다른 근거로 정할 때(지방: 하루 8시간은 원문, 반일은 준비 중 → halfDayHours null) */
  leaveUnits?: LeaveUnitsRules;
  /**
   * 연도 중 임용·퇴직한 해의 연가 계산(개월 환산·반올림)을 기본 구역(국가 복무규정 제17조제2항)과 다른 근거로 정할 때.
   * 지방: 지방공무원 복무규정 제7조의2제2항·제3항제2호(같은 셈법, 근거가 지방 원문)
   */
  leaveFirstYear?: LeaveRules['firstYear'];
  /** 봉급 계산의 근거 조문을 기본 구역(공무원보수규정 제22조·제24조)과 다른 근거로 둘 때(지방: 지방공무원 보수규정 제21조·제23조) */
  payCalc?: PayCalcSources;
  /**
   * 값은 기본 구역(근무시간 9~18시, 정액급식비 월 16만원)을 그대로 쓰되 근거 조문이 다른 직종(지방: 지방공무원 복무규정 제2조,
   * 지방공무원 수당 등에 관한 규정 제18조). 근거 법령 화면이 '모든 직종에 같은 규정' 대신 직종 칸에 보인다
   */
  workHoursSource?: SourceRef;
  mealSource?: SourceRef;
  notes?: string[];
}

export interface TracksSection {
  ladders: Record<LadderId, Ladder>;
  items: Record<TrackId, TrackRules>;
}

/** 일반직 기본 구역(열두 개). 근거 법령 화면이 이 순서로 보여 준다 */
export interface BaseRuleSections {
  retirement: RetirementRules;
  probation: ProbationRules;
  salary: SalaryRules;
  stepRaise: StepRaiseRules;
  promotionStep: PromotionStepRules;
  payday: PaydayRules;
  workHours: WorkHoursRules;
  leave: LeaveRules;
  promotion: PromotionRules;
  allowances: AllowanceRules;
  holidays: HolidayRules;
  /** 임용 전 군 복무 경력(#34) */
  priorService: PriorServiceRules;
}

/** 직종 확대 구역: 별표 4·8·10·11 봉급표, 직종별 규정·계급 사다리 */
export interface CareerRuleSections {
  payTables: PayTablesSection;
  tracks: TracksSection;
}

/** 연도 파일에 들어갈 수 있는 규정 항목(열네 구역) */
export interface RuleSections extends BaseRuleSections, CareerRuleSections {}

/** 일반직 기본 구역의 키(열두 개) */
export type SectionKey = keyof BaseRuleSections;
/** 직종 확대 구역의 키 */
export type CareerSectionKey = keyof CareerRuleSections;
/** 모든 구역의 키(열네 개) */
export type RuleSectionKey = SectionKey | CareerSectionKey;

export const SECTION_KEYS: readonly SectionKey[] = [
  'retirement',
  'probation',
  'salary',
  'stepRaise',
  'promotionStep',
  'payday',
  'workHours',
  'leave',
  'promotion',
  'allowances',
  'holidays',
  'priorService',
];
export const CAREER_SECTION_KEYS: readonly CareerSectionKey[] = ['payTables', 'tracks'];
/** 어느 해든 extends 를 따라가 모두 있어야 하는 구역(열네 개) */
export const RULE_SECTION_KEYS: readonly RuleSectionKey[] = [
  ...SECTION_KEYS,
  ...CAREER_SECTION_KEYS,
];

/** data/<연도>.json 원본 */
export interface RulesFile extends Partial<RuleSections> {
  schema: 1;
  year: number;
  /** 이 연도 파일에 없는 항목을 가져올 연도 */
  extends?: number;
  target: { id: string; label: string };
  /** verified: 모든 항목 확인 / partial: 일부만 확정(나머지는 extends 연도 값) */
  status: 'verified' | 'partial';
  /** 원문 확인일 */
  verifiedAt: string;
  /** 아직 확정되지 않아 이전 연도 값을 쓰는 항목 */
  pending?: RuleSectionKey[];
  notes?: string[];
  laws: Record<string, LawInfo>;
}

/** 한 해에 적용할, 빠진 항목이 없는 규정 */
export interface Rules extends RuleSections {
  /** 이 규정을 적용하려는 연도 */
  year: number;
  target: { id: string; label: string };
  laws: Record<string, LawInfo>;
  meta: {
    /** 각 항목이 실제로 어느 연도 파일에서 왔는지 */
    sectionYear: Record<RuleSectionKey, number>;
    /** 봉급표마다 실제로 어느 연도 파일에서 왔는지(table3 은 sectionYear.salary) */
    payTableYear: Record<PayTableId, number>;
    /** 해당 연도 파일이 없어 이전 연도 파일을 통째로 쓰는 중인지 */
    fallback: boolean;
    /** 해당 연도 파일이 있다면 그 상태 */
    status: 'verified' | 'partial';
    verifiedAt: string;
    notes: string[];
  };
}
