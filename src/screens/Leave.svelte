<script lang="ts">
  import { tick, untrack } from 'svelte';
  import { emitCue } from '../lib/fx/cues.ts';
  import {
    busiestMonthText,
    formatMonthBarValue,
    formatMonthDayMaybeYear,
    formatSpan,
    leaveBalance,
    josa,
    withRo,
  } from '../lib/app/format.ts';
  import { cite as citeOf, lawName } from '../lib/app/cite.ts';
  import { app } from '../lib/app/state.svelte.ts';
  import { calendar, view } from '../lib/app/view.svelte.ts';
  import {
    addDays,
    completedMonths,
    formatKorean,
    formatMonthDay,
    startOfMonth,
    weekdayName,
    yearOf,
    type Ymd,
  } from '../lib/calc/date.ts';
  import {
    checkNewLeave,
    formatLeaveHours,
    hoursOfKind,
    kindLabel,
    recordsOfYear,
    serviceMonthsInYear,
    workdaysInRange,
  } from '../lib/calc/leave.ts';
  import { spanTotalMonths } from '../lib/calc/career-span.ts';
  import { addHours, formatDetailedDuration, minutesOf } from '../lib/calc/duration.ts';
  import { savingsAvailableOn, savingsFits, savingsLedger } from '../lib/calc/leave-bank.ts';
  import { isAvailable } from '../lib/rules/index.ts';
  import type { Unavailable } from '../lib/rules/types.ts';
  import { nav } from '../lib/app/nav.svelte.ts';
  import { LIMITS, type LeaveKind, type LeavePool } from '../lib/store/schema.ts';
  import ChipRadio from '../lib/ui/ChipRadio.svelte';
  import OffNote from '../lib/ui/OffNote.svelte';
  import DateInput from '../lib/ui/DateInput.svelte';
  import Icon from '../lib/ui/Icon.svelte';
  import Modal from '../lib/ui/Modal.svelte';
  import Progress from '../lib/ui/Progress.svelte';
  import Stepper from '../lib/ui/Stepper.svelte';
  import Win from '../lib/ui/Win.svelte';
  import LeaveCalendar from './leave/LeaveCalendar.svelte';
  import LeaveCompWindow from './leave/LeaveCompWindow.svelte';
  import LongLeaveWindow from './leave/LongLeaveWindow.svelte';
  import PaceLine from './leave/PaceLine.svelte';
  import SavingsWindow from './leave/SavingsWindow.svelte';
  import YearEndDialog from './leave/YearEndDialog.svelte';

  const leave = $derived(view.leave);
  const hpd = $derived(leave.hoursPerDay);
  /**
   * 본문에 다는 짧은 근거: '국가공무원 복무규정 제15조' / '지방공무원 복무규정 제7조'(paragraph 면 '제17조제2항').
   * 직종 해석 결과의 근거에서 읽는다(직종마다 근거 법령이 다르다 — 손으로 쓰지 않는다)
   */
  const lawOf = (law: string) => lawName(view.rules.laws, law);
  const cite = (source: { law: string; article: string }, paragraph = false) =>
    citeOf(view.rules.laws, source, paragraph);
  /** 이 직종의 연가 규정(연가 단위·연가보상비·미리 쓰기는 직종마다 다르다) */
  const career = $derived(view.careerRules);
  const rules = $derived(career.leave);
  /**
   * 반일 연가 단위를 원문으로 확인하지 못한 직종(지방 일반직): 오전·오후 반일 단추를 숨기고 '준비 중'으로 알린다.
   * 직종을 바꾸기 전에 적은 반일 기록은 저장된 시간 그대로 보이고 센다
   */
  const halfDayOff = $derived<Unavailable | null>(
    rules.units.halfDayHours === null
      ? {
          status: 'pending',
          reason: `${lawOf(rules.units.source.law)}에는 반일 연가 조문이 없어요. 반나절을 쓰셨다면 쓴 시간만큼 시간 연가로 적어 주세요.`,
        }
      : null,
  );
  /** 연가 화면 문구: 교원은 나이스(교원휴가 예규). 없으면 일반 문구 */
  const screen = $derived(career.track.leaveScreen ?? null);
  /**
   * 연가 저축이 '해당 없음'인 직종(교원 — 교원휴가 예규 제10조): 부여 일수 도움말에 저축을 말하지 않는다.
   * 직종 이름이 아니라 규정 데이터의 연가 저축 항목(leaveSaving)을 본다
   */
  const savingNone = $derived(
    !isAvailable(career.leave.saving) &&
      (career.leave.saving as unknown as Unavailable).status === 'none',
  );
  /** 연가 저축 규정(꺼져 있으면 null — 통장·'저축연가에서 쓰기'가 없다) */
  const savingRule = $derived(isAvailable(career.leave.saving) ? career.leave.saving : null);
  /** 연가 저축이 꺼진 까닭(교원 '해당 없음', 준비 중). 켜져 있으면 null */
  const savingOff = $derived(
    isAvailable(career.leave.saving) ? null : (career.leave.saving as unknown as Unavailable),
  );
  const advance = $derived(isAvailable(career.leave.advance) ? career.leave.advance : null);
  /** 연가 일수 계산이 꺼진 직종(준비 중): 재직기간 계산·제15조 문구를 쓰지 않고, 넣기 전에는 남은 숫자도 보이지 않는다 */
  const annualOff = $derived(
    isAvailable(career.leave.annual) ? null : (career.leave.annual as unknown as Unavailable),
  );
  /**
   * 임용 전 군 복무(#34)를 넣어 센 올해 연가의 근거 한 줄. 군 복무 기간은 따로 적지 않고 '포함'만 쓴다
   * (기간은 설정 '내 정보'에서만 보인다). 직접 고친 부여 일수거나 연가 일수가 꺼져 있으면 없다
   */
  const creditLine = $derived.by(() => {
    const cv = view.leaveCreditView;
    const annual = career.leave.annual;
    if (!cv || leave.overridden || !isAvailable(annual)) return null;
    if (!cv.active)
      return `임용 전 군 복무는 임용 1개월이 되는 ${formatKorean(cv.gate, false)}부터 재직기간에 넣어 세요(처음 연가가 생기는 날은 그대로예요).`;
    const months = spanTotalMonths(cv.tenure);
    const tier = annual.tiers.find(
      (t) => months >= t.fromMonths && (t.toMonths === null || months < t.toMonths),
    );
    if (!tier) return null;
    const worked = serviceMonthsInYear(
      view.profile.hireDate,
      leave.year,
      rules.firstYear.minDaysForMonth,
      view.retireDate ?? undefined,
    );
    const parts = [
      `재직기간 ${formatSpan(cv.tenure)}(임용 전 군 복무 포함)`,
      `${bandText(tier)} ${tier.days}일`,
    ];
    if (worked < 12)
      parts.push(`올해 근무 ${worked}개월이라 ${formatLeaveHours(leave.autoHours, hpd)}`);
    return `${parts.join(' · ')}.${cv.withDays ? ' 일 단위는 보수 업무지침의 방식(30일을 1개월로)으로 셌어요.' : ''}`;
  });
  /** 넣은 군 복무 형태가 연가 재직기간에 들어가는지 확인하지 못했을 때(숫자 없이 한 줄). 형태 이름은 쓰지 않는다 */
  const creditOff = $derived.by<Unavailable | null>(() => {
    if (!view.leaveCreditPending) return null;
    const rule = career.priorService.leaveCredit;
    return {
      status: 'pending',
      reason: isAvailable(rule)
        ? '넣은 임용 전 군 복무가 연가 재직기간에 들어가는지 원문으로 확인하지 못해 넣지 않았어요.'
        : rule.reason,
    };
  });
  /** 미리 쓰기 표의 기간 이름('1년 이상 2년 미만'). 데이터에 이름이 있으면 그대로 */
  function monthsText(months: number): string {
    if (months % 12 === 0) return `${months / 12}년`;
    return months < 12 ? `${months}개월` : `${Math.floor(months / 12)}년 ${months % 12}개월`;
  }
  function bandText(tier: { fromMonths: number; toMonths: number | null; label?: string }): string {
    if (tier.label) return tier.label;
    if (tier.toMonths === null) return `${monthsText(tier.fromMonths)} 이상`;
    if (tier.fromMonths === 0) return `${monthsText(tier.toMonths)} 미만`;
    return `${monthsText(tier.fromMonths)} 이상 ${monthsText(tier.toMonths)} 미만`;
  }

  /**
   * 연초 재직기간으로 센 직종(tenureBasis 'year-start')에서 올해 재직기간 구간이 바뀌는 날의 안내.
   * 그날부터 늘어나는지는 원문으로 확인하지 못해 늘어날 일수의 숫자는 쓰지 않는다
   */
  function pendingChangeText(date: Ymd): string {
    const span = monthsText(completedMonths(view.profile.hireDate, date));
    const when = date <= view.today ? '됐어요' : '돼요';
    return `${formatMonthDay(date, false)}에 재직 ${josa(span, '이', '가')} ${when}. 그날부터 올해 연가가 늘어나는지는 이 직종의 기준을 원문으로 확인하지 못해(준비 중), 연초 재직기간으로 센 ${withRo(formatLeaveHours(leave.grantedHours, hpd))} 보여 드려요. 기관 기준이 다르면 '부여 일수 고치기'로 맞춰 주세요.`;
  }

  function firstWorkdayFrom(date: Ymd): Ymd {
    let cur = date;
    for (let i = 0; i < 14 && !calendar.isWorkday(cur); i += 1) cur = addDays(cur, 1);
    return cur;
  }

  let selected = $state<Ymd>(untrack(() => firstWorkdayFrom(view.today)));
  let month = $state<Ymd>(untrack(() => startOfMonth(firstWorkdayFrom(view.today))));
  let hours = $state(2);
  let minutes = $state(0);
  let pickedKind = $state<LeaveKind | null>(null);
  let timeKind = $state<'hours' | 'late' | 'early' | 'out'>('hours');
  const timeHours = $derived((hours * 60 + minutes) / 60);
  let memo = $state('');
  let message = $state('');
  let showGrant = $state(false);
  let showRange = $state(false);
  let entryEl = $state<HTMLElement>();
  /** 기록할 몫(#33): 올해 연가 / 저축연가 */
  let pool = $state<LeavePool>('annual');
  /** 연말 정리 대화상자가 정리하는 해(닫혀 있으면 null) */
  let yearEnd = $state<number | null>(null);

  const selectedIsWorkday = $derived(calendar.isWorkday(selected));
  const selectedHoliday = $derived(calendar.holidayName(selected));
  const todayIsWorkday = $derived(calendar.isWorkday(view.today));
  const selectedHours = $derived(
    view.data.leave.records
      .filter((r) => r.date === selected)
      .reduce((sum, r) => addHours(sum, r.hours), 0),
  );
  const listYear = $derived(yearOf(month));
  const yearRecords = $derived([...recordsOfYear(view.data.leave.records, listYear)].reverse());
  const maxMonthHours = $derived(Math.max(hpd, ...leave.byMonth));
  /** 고른 날 새 기록으로 쓸 수 있는 저축연가(그날 쓰기 시작한 것만, 뒤의 예정 기록 몫은 남긴다) */
  const savedOn = (date: Ymd) =>
    savingRule
      ? savingsAvailableOn(savingRule, view.data.leave.savings, view.data.leave.records, date)
      : 0;
  const savedSelected = $derived(savedOn(selected));
  /**
   * 고른 날 쓸 저축연가가 없을 때의 안내(#45): 넣은 것이 아직 쓸 수 없는 것뿐이면(연말 저축 등) 언제부터인지,
   * 통장이 비었으면 통장에 넣으라고
   */
  const savedEmptyHint = $derived.by(() => {
    const none = '이날 쓸 수 있는 저축연가가 없어요.';
    if (!savingRule || view.data.leave.savings.length === 0)
      return `${none} 저축연가 통장에 넣으면 고를 수 있어요.`;
    const at = savingsLedger(
      savingRule,
      view.data.leave.savings,
      view.data.leave.records,
      selected,
    );
    if (at.pendingHours > 0 && at.nextFrom)
      return `${none} 넣은 저축연가는 ${formatMonthDayMaybeYear(at.nextFrom, selected, false)}부터 쓸 수 있어요.`;
    if (at.pendingHours > 0) return `${none} 연말 저축은 그 해가 끝나야 생겨요.`;
    return none;
  });
  const POOL_LABEL: Record<LeavePool, string> = { annual: '올해 연가', saved: '저축연가' };
  const poolOptions = $derived([
    { value: 'annual' as const, label: POOL_LABEL.annual },
    { value: 'saved' as const, label: POOL_LABEL.saved, disabled: savedSelected === 0 },
  ]);
  // 고른 날 쓸 저축연가가 없으면 올해 연가로 돌린다
  $effect(() => {
    if (pool === 'saved' && savedSelected === 0) pool = 'annual';
  });
  /** 그 기록(올해 연가)을 저축연가로 바꿀 수 있는지: 그날 쓸 수 있는 저축연가가 그 기록 시간 이상 */
  const canMoveToSaved = (date: Ymd, need: number) =>
    savingRule !== null &&
    view.data.leave.savings.length > 0 &&
    savingsFits(savingRule, view.data.leave.savings, view.data.leave.records, date, need);
  /** 저축연가가 모자라면 그 까닭(없으면 '') */
  function savedShort(date: Ymd, need: number): string {
    const have = savedOn(date);
    if (need <= have) return '';
    return `저축연가가 모자라요. ${formatMonthDay(date, false)}에 쓸 수 있는 저축연가는 ${formatLeaveHours(have, hpd)}이에요.`;
  }

  let pickedEl = $state<HTMLElement>();
  /**
   * 달력에서 Enter(#45): 고른 날을 보이는 '고른 날' 줄로 포커스를 옮긴다. 그 줄(날짜·예정·기록됨)을 읽고
   * 다음 Tab 이 바로 기록 단추로 간다
   */
  async function confirmPick() {
    await tick();
    pickedEl?.focus();
  }

  function select(date: Ymd) {
    selected = date;
    pickedKind = null;
    message = '';
    if (date.slice(0, 7) !== month.slice(0, 7)) month = startOfMonth(date);
  }

  function choose(kind: LeaveKind) {
    pickedKind = kind;
    message = '';
  }

  function add(kind: LeaveKind) {
    const entry = { date: selected, kind, hours: timeHours };
    const problem = checkNewLeave(
      rules,
      calendar,
      view.data.leave.records,
      view.profile.hireDate,
      entry,
    );
    const amount = hoursOfKind(rules, kind, timeHours);
    const short = problem ? '' : pool === 'saved' ? savedShort(selected, amount) : '';
    if (problem || short) {
      message = problem ?? short;
      return;
    }
    message = '';
    const before = new Set(view.data.leave.records.map((r) => r.id));
    const from = pool;
    // 다른 탭이 바꾼 데이터를 따라가느라 버렸으면 app 이 알린다(메모는 남겨 다시 누르면 된다)
    if (!app.addLeave([{ date: selected, kind, hours: amount, memo, pool: from }])) return;
    const added = view.data.leave.records.filter((r) => !before.has(r.id)).map((r) => r.id);
    emitCue('leave-recorded');
    memo = '';
    pickedKind = null;
    // 다음 기록이 모르고 저축연가에서 나가지 않게, 기록한 뒤에는 늘 올해 연가로 돌린다
    pool = 'annual';
    app.toast(
      `${formatMonthDay(selected)} ${kindLabel(kind, amount)} 연가를 ${from === 'saved' ? '저축연가에서 ' : ''}${selected > view.today ? '예정으로 ' : ''}기록했어요.`,
      'good',
      'icon-palm',
      6000,
      { label: '되돌리기', run: () => app.removeLeaves(added) },
    );
  }

  function remove(id: string) {
    const removed = app.removeLeave(id);
    if (!removed) return;
    app.toast(`${formatMonthDay(removed.date)} 기록을 지웠어요.`, 'info', 'icon-trash', 6000, {
      label: '되돌리기',
      run: () => app.restoreLeave(removed),
    });
  }

  // ── 자동 계산의 근거(#47) ───────────────────────────────────────────
  /** 연가 일수를 계산하는 직종에서만(꺼진 직종은 넣은 값만 쓴다) */
  const basis = $derived(annualOff ? null : view.leaveBasis);
  /** '소속 기관 인사시스템(e-사람 등)' 대신 짧은 이름: 'e-사람'·'나이스' */
  const recordSystemName = $derived(
    screen ? screen.recordSystem.replace(/\(.*\)$/, '') : '인사기록(e-사람 등)',
  );
  const tenureText = (months: number) =>
    months < 12
      ? `${months}개월`
      : months % 12 === 0
        ? `${months / 12}년`
        : `${Math.floor(months / 12)}년 ${months % 12}개월`;
  const basisTierText = $derived.by(() => {
    const b = basis;
    if (!b) return '';
    const when =
      b.tenureBasis === 'year-start'
        ? `${formatKorean(b.asOf, false)}에 센 연초 재직기간`
        : '사용 직전일까지 센 기간';
    const credit = b.creditIncluded ? ' · 임용 전 군 복무 포함' : '';
    if (!b.tier)
      return `연가 재직기간 ${tenureText(b.tenureMonths)}(${when}${credit})이라 아직 연가가 생기지 않았어요.`;
    return `연가 재직기간 ${tenureText(b.tenureMonths)}(${when}${credit}) → ${bandText(b.tier)} 구간 ${b.tier.days}일.`;
  });
  const basisWorkedText = $derived.by(() => {
    const b = basis;
    if (!b || !b.tier || b.workedMonths >= 12) return '';
    return `올해 근무하는 달이 ${b.workedMonths}개월이라 ${b.tier.days}일 × ${b.workedMonths} ÷ 12를 반올림해 ${b.autoDays}일이에요(${cite(rules.firstYear.source, true)}).`;
  });
  const basisNextText = $derived.by(() => {
    const b = basis;
    if (!b || !b.nextTier || b.tenureBasis !== 'day-before-use') return '';
    const reach = tenureText(b.nextTier.tier.fromMonths);
    return `재직 ${josa(reach, '이', '가')} 되는 ${formatKorean(b.nextTier.from, false)}부터는 ${bandText(b.nextTier.tier)} 구간 ${b.nextTier.tier.days}일로 셈해요.`;
  });
  /** 자동 계산이 모르는 것. 직종의 규정 데이터(군 복무 크레딧·저축)를 보고 해당하는 줄만 */
  const basisGaps = $derived.by(() => {
    const out: string[] = [];
    const creditRule = career.priorService.leaveCredit;
    out.push(
      basis?.creditIncluded
        ? '임용 전 군 복무 말고 재직기간에 들어가는 다른 경력(인정 경력)'
        : isAvailable(creditRule) && !view.profile.priorService
          ? "재직기간에 들어가는 임용 전 경력(군 복무는 설정 '내 정보'에서 넣을 수 있어요)"
          : '재직기간에 들어가는 임용 전 경력(인정 경력)',
    );
    out.push(
      savingNone
        ? '성실 근무 가산(총 2일 이내)처럼 기관이 더한 일수'
        : '가산 연가(유사 경력·성실 근무 등)처럼 기관이 더한 일수',
    );
    out.push('연도 중 휴직·정직·결근 등으로 줄어든 일수');
    out.push('재직기간을 세는 기준일, 연도 중 임용·퇴직한 해의 근무 개월을 세는 방식의 차이');
    if (savingRule) out.push('저축연가(부여 일수에 더하지 않고 저축연가 통장에 따로 넣어요)');
    return out;
  });
  /** 넣은 값 − 자동 계산(같으면 '') */
  const gapText = (granted: number, auto: number) => {
    if (granted === auto) return '';
    const diff = formatLeaveHours(Math.abs(granted - auto), hpd);
    return granted > auto ? `넣은 값이 ${diff} 더 많아요` : `넣은 값이 ${diff} 더 적어요`;
  };
  const grantGap = $derived(gapText(leave.grantedHours, leave.autoHours));

  // ── 부여 일수 직접 수정 ──────────────────────────────────────────────
  let grantDays = $state(0);
  let grantHours = $state(0);
  /** 대화상자를 연 때의 app.dataGeneration(그 사이 다른 탭의 값을 따라갔으면 옛 값으로 채운 것을 쓰지 않는다) */
  let grantBase = 0;
  /** 대화상자에서 고르는 값과 자동 계산을 나란히(#47) */
  const grantCompare = $derived.by(() => {
    const want = grantDays * hpd + grantHours;
    const gap = gapText(want, leave.autoHours);
    return `넣는 값 ${formatLeaveHours(want, hpd)} · 자동 계산 ${formatLeaveHours(leave.autoHours, hpd)}${gap ? ` (${gap})` : ''}`;
  });
  function openGrant() {
    grantDays = Math.floor(leave.grantedHours / hpd);
    grantHours = leave.grantedHours % hpd;
    grantBase = untrack(() => app.dataGeneration);
    showGrant = true;
  }
  // 다른 탭이 바꾼 데이터를 따라가느라 버렸으면(대화상자를 연 뒤 먼저 따라갔어도. app 이 알린다) 대화상자는 닫고
  // 고쳤다고 하지 않는다. 다시 열면 바뀐 데이터로 시작한다
  function saveGrant() {
    const kept = app.setGrantOverride(leave.year, grantDays * hpd + grantHours, grantBase);
    showGrant = false;
    if (kept) app.toast('올해 부여 일수를 고쳤어요.', 'good', 'icon-pencil');
  }
  function resetGrant() {
    const kept = app.setGrantOverride(leave.year, null, grantBase);
    showGrant = false;
    if (!kept) return;
    app.toast(
      annualOff ? '직접 넣은 부여 일수를 지웠어요.' : '재직기간으로 자동 계산하도록 되돌렸어요.',
      'info',
      'icon-undo',
    );
  }
  // 홈 연가 창의 [부여 일수 넣기]로 들어오면 대화상자를 바로 연다
  $effect(() => {
    if (nav.editGrantRequested) {
      nav.editGrantRequested = false;
      untrack(openGrant);
    }
  });

  // ── 연말 정리·저축연가(#33) ─────────────────────────────────────────
  function openYearEnd() {
    yearEnd = untrack(() => view.yearEndYear);
  }
  // 홈 연가 창의 [연말 정리 해 보기]로 들어오면 대화상자를 바로 연다
  $effect(() => {
    if (nav.yearEndRequested) {
      nav.yearEndRequested = false;
      untrack(openYearEnd);
    }
  });
  /** 기록이 나간 몫을 바꾼다(올해 연가 ↔ 저축연가) */
  function switchPool(id: string, to: LeavePool, date: Ymd, amount: number) {
    if (to === 'saved') {
      const short = savedShort(date, amount);
      if (short) {
        app.toast(short, 'warn', 'icon-warn');
        return;
      }
    }
    if (!app.setLeavePool(id, to)) return;
    app.toast(
      `${formatMonthDay(date)} 기록을 ${to === 'saved' ? '저축연가에서 쓴 것으로' : '올해 연가에서 쓴 것으로'} 바꿨어요.`,
      'good',
      'icon-pencil',
      6000,
      {
        label: '되돌리기',
        run: () => void app.setLeavePool(id, to === 'saved' ? 'annual' : 'saved'),
      },
    );
  }
  /** 통장의 '모자란 기록'에서 그날로 간다(달력·기록 목록이 그 달로 옮긴다) */
  function pickRecord(date: Ymd) {
    select(date);
    document
      .getElementById('leave-records')
      ?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  // ── 여러 날 한꺼번에 ─────────────────────────────────────────────────
  let rangeFrom = $state<Ymd | ''>('');
  let rangeTo = $state<Ymd | ''>('');
  const rangeDays = $derived.by(() => {
    if (!rangeFrom || !rangeTo || rangeTo < rangeFrom) return [];
    const taken = new Set(view.data.leave.records.map((r) => r.date));
    return workdaysInRange(calendar, rangeFrom, rangeTo).filter(
      (d) => !taken.has(d) && d >= view.profile.hireDate,
    );
  });
  function openRange() {
    rangeFrom = selected;
    rangeTo = selected;
    showRange = true;
  }
  /** 여러 날을 저축연가에서 쓸 때 모자란지(마지막 날 기준으로 합계를 본다) */
  const rangeShort = $derived(
    pool === 'saved' && rangeDays.length > 0
      ? savedShort(rangeDays[rangeDays.length - 1] as Ymd, rangeDays.length * hpd)
      : '',
  );
  function saveRange() {
    const days = rangeDays;
    if (days.length === 0 || rangeShort) return;
    const before = new Set(view.data.leave.records.map((r) => r.id));
    const from = pool;
    const kept = app.addLeave(
      days.map((date) => ({ date, kind: 'day' as const, hours: hpd, memo, pool: from })),
    );
    showRange = false;
    if (!kept) return;
    const added = view.data.leave.records.filter((r) => !before.has(r.id)).map((r) => r.id);
    emitCue('leave-recorded');
    memo = '';
    pool = 'annual';
    select(days[0] as Ymd);
    app.toast(
      `${days.length}일 연가를 ${from === 'saved' ? '저축연가에서 ' : ''}기록했어요.`,
      'good',
      'icon-palm',
      6000,
      { label: '되돌리기', run: () => app.removeLeaves(added) },
    );
  }

  /** 징검다리 고르기: 하루면 그 날을 고르고, 이틀 이상이면 '여러 날 한꺼번에'를 그 기간으로 연다 */
  function pickBridge(dates: Ymd[]) {
    const first = dates[0] as Ymd;
    select(first);
    if (dates.length > 1) {
      rangeFrom = first;
      rangeTo = dates[dates.length - 1] as Ymd;
      showRange = true;
      return;
    }
    entryEl?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  /** 올해가 아닌 날짜에는 연도를 붙인다(11월에 보는 '5월 1일'이 지난 5월로 읽히지 않게) */
  const md = (date: Ymd, withWeekday = true) =>
    formatMonthDayMaybeYear(date, view.today, withWeekday);

  const bridges = $derived(view.bridges.slice(0, 4));
  const allocation = $derived(view.leaveAvailable);
  const balance = $derived(
    leaveBalance(allocation.availableHours, leave.grantedHours, leave.rate, hpd),
  );
  const hasAllocation = $derived(allocation.compHours > 0 || allocation.savingHours > 0);
  const balanceLabel = $derived(
    hasAllocation ? (balance.over ? '배정 초과' : '사용 가능 연가') : balance.label,
  );

  /** 기록 목록은 최근 것부터 몇 건만 보여 주고 '더 보기'로 펼친다(페이지 안 스크롤 상자 대신) */
  const RECORDS_STEP = 10;
  let recordLimit = $state(RECORDS_STEP);
  const shownRecords = $derived(yearRecords.slice(0, recordLimit));
</script>

<div class="page">
  <div class="col">
    <Win title="올해 연가" icon="icon-palm" id="leave-summary" area="summary">
      {#snippet aside()}{leave.year}년{/snippet}
      <div class="stack wide">
        {#if leave.needsManualGrant}
          <div class="kv">
            <span>사용</span>
            <strong class="big">{formatLeaveHours(leave.usedHours, hpd)}</strong>
          </div>
        {:else}
          <div class="kv">
            <span>{balanceLabel}</span>
            <strong class="big" class:warn={balance.over}>
              {formatDetailedDuration(Math.abs(allocation.availableHours), hpd)}
            </strong>
          </div>
          {#if hasAllocation}
            <div class="stack cap" id="leave-allocation">
              <div class="kv">
                <span>보상·저축 차감 전 잔여</span>
                <span>{formatLeaveHours(leave.remainingHours, hpd)}</span>
              </div>
              <div class="kv">
                <span>연가보상 예정</span>
                <span>{formatLeaveHours(allocation.compHours, hpd)}</span>
              </div>
              <div class="kv">
                <span>올해 말 저축 예정</span>
                <span>{formatLeaveHours(allocation.savingHours, hpd)}</span>
              </div>
              {#if balance.over}
                <p class="note warn">
                  보상·저축 배정이 잔여 연가를 넘어요. 연말 정리에서 조정해 주세요.
                </p>
              {/if}
            </div>
          {/if}
          <Progress
            value={leave.rate}
            label="올해 연가 사용률"
            valueText={leave.grantedHours > 0 ? `${balance.rateText} 사용` : '부여된 연가 없음'}
            cells={Math.max(4, Math.min(24, Math.round(leave.grantedHours / hpd)))}
          />
        {/if}
        <dl class="stack">
          <div class="kv">
            <dt>부여</dt>
            <dd>
              {#if leave.needsManualGrant}
                <span class="muted">직접 넣어 주세요</span>
              {:else}
                {formatLeaveHours(leave.grantedHours, hpd)}
                <span class="cap muted">
                  {leave.overridden ? '(직접 넣은 값)' : '(재직기간으로 계산)'}
                </span>
              {/if}
            </dd>
          </div>
          {#if leave.overridden && !annualOff}
            <!-- 넣은 값과 자동 계산을 나란히(#47): '기관 부여 20일 · 자동 계산 17일' -->
            <div class="kv" id="leave-auto-row">
              <dt>자동 계산</dt>
              <dd>
                {formatLeaveHours(leave.autoHours, hpd)}
                {#if grantGap !== ''}<span class="cap muted">({grantGap})</span>{/if}
              </dd>
            </div>
          {/if}
          <!-- 부여 일수를 넣기 전에는 위 큰 글자가 사용 시간이라 같은 줄을 되풀이하지 않는다(예정만 덧붙인다) -->
          {#if !leave.needsManualGrant || leave.plannedHours > 0}
            <div class="kv">
              <dt>{leave.needsManualGrant ? '그중 예정' : '사용'}</dt>
              <dd>
                {#if leave.needsManualGrant}
                  {formatLeaveHours(leave.plannedHours, hpd)}
                {:else}
                  {formatLeaveHours(leave.usedHours, hpd)}
                  {#if leave.plannedHours > 0}<span class="cap muted">
                      (예정 {formatLeaveHours(leave.plannedHours, hpd)} 포함)
                    </span>{/if}
                {/if}
              </dd>
            </div>
          {/if}
          {#if leave.usedSavedHours > 0}
            <!-- 사용률은 올해 연가 기준이다. 저축연가에서 쓴 기록은 따로 센다(#33) -->
            <div class="kv" id="leave-saved-used">
              <dt>저축연가에서</dt>
              <dd>
                {formatLeaveHours(leave.usedSavedHours, hpd)} <span class="cap muted">(따로)</span>
              </dd>
            </div>
          {/if}
          {#if !leave.needsManualGrant}
            <div class="kv">
              <dt>사용률</dt>
              <dd class="num">{balance.rateText}</dd>
            </div>
          {/if}
        </dl>
        {#if !savingRule && leave.usedSavedHours > 0}
          <!-- 직종을 바꾸었거나 불러온 기록: 이 직종은 통장이 없어 저축연가 기록이 따로 남는다 -->
          <p class="note" id="leave-saved-orphan">
            이 직종은 저축연가 통장을 쓰지 않아요. 저축연가로 적힌 기록({formatLeaveHours(
              leave.usedSavedHours,
              hpd,
            )})은 올해 연가 사용에 넣지 않았어요. 올해 연가에서 쓴 것이면 기록 목록의 [올해
            연가로]를 눌러 바꿔 주세요.
          </p>
        {/if}
        <!-- 남은 연가 소진 페이스(#57): 남은 연가가 하루 이상일 때만 -->
        <PaceLine />
        {#if creditLine}<p class="cap muted" id="leave-credit">{creditLine}</p>{/if}
        {#if creditOff}<OffNote label="연가 재직기간" off={creditOff} id="leave-credit-off" />{/if}
        {#if leave.nextChange}
          <p class="note">
            {formatKorean(leave.nextChange.date)}부터 재직기간이 늘어 올해 연가가 {withRo(
              formatLeaveHours(leave.nextChange.hours, hpd),
            )} 늘어요.
          </p>
        {/if}
        {#if leave.pendingChange}
          <!-- 연초 재직기간으로 센 직종(지방 일반직): 구간이 바뀌는 날은 알리되 늘어날 일수의 숫자는 보이지 않는다 -->
          <p class="note" id="leave-pending-change">
            {pendingChangeText(leave.pendingChange.date)}
          </p>
        {/if}
        {#if leave.needsManualGrant}
          <p class="note" id="leave-manual-grant">
            올해 연가 일수를 직접 넣어 주세요. 넣으면 남은 연가와 사용률을 셀 수 있어요.
          </p>
          {#if annualOff}<OffNote label="연가 일수" off={annualOff} id="leave-annual-off" />{/if}
        {:else if leave.grantedHours === 0 && !leave.overridden}
          <p class="note">임용 후 1개월이 지나면 연가가 생겨요.</p>
        {/if}
        {#if leave.remainingHours < 0 && view.advanceLimit !== null}
          <p class="note warn">
            부여된 연가보다 많이 썼어요. 다음 재직기간의 연가를 미리 쓰는 한도는 지금 {view.advanceLimit}일이에요{advance
              ? `(${lawOf(advance.source.law)} ${advance.source.article})`
              : ''}.{savingRule
              ? " 저축연가가 있으면 그 기록을 '저축연가'로 바꿀 수 있어요(기록 목록의 [저축연가로]). 남은 연가를 넘겨 쓰면 저축연가에서 빼고, 저축연가도 없으면 결근으로 볼 수 있어요(예규)."
              : ''}
          </p>
        {/if}
        <div class="btn-row">
          <button type="button" class="btn small" onclick={openGrant}>
            <Icon name="icon-pencil" />
            {leave.needsManualGrant ? '부여 일수 넣기' : '부여 일수 고치기'}
          </button>
          {#if view.yearEndPrompt}
            <button
              type="button"
              class="btn primary small"
              onclick={openYearEnd}
              id="leave-year-end-prompt"
            >
              <Icon name="icon-calendar" />
              {view.yearEndYear}년 연말 정리
            </button>
          {/if}
        </div>
        {#if basis}
          <!-- 자동 계산의 근거와 자동으로 반영하지 않는 것(#47). 차이의 원인을 단정하지 않고 목록으로만 보인다 -->
          <details class="basis cap" id="leave-basis">
            <summary>자동 계산 근거와 차이가 날 수 있는 까닭</summary>
            <div class="stack">
              <p id="leave-basis-tier">{basisTierText}</p>
              {#if basisWorkedText}<p>{basisWorkedText}</p>{/if}
              {#if basisNextText}<p class="muted">{basisNextText}</p>{/if}
              <p><strong>자동으로 반영하지 않는 것</strong></p>
              <ul class="gaps" id="leave-basis-gaps">
                {#each basisGaps as gap, i (i)}<li>{gap}</li>{/each}
              </ul>
              <p>
                기관에서 부여한 일수와 다르면 이런 차이가 있을 수 있어요. 이 장부는 그 까닭을 알 수
                없어서, {recordSystemName}에 나온 올해 일수를 그대로 넣어 주시면 그 값으로 세요.
              </p>
              <div class="btn-row">
                <button type="button" class="btn small" onclick={openGrant}>
                  <Icon name="icon-pencil" /> 기관 부여 일수 넣기
                </button>
              </div>
            </div>
          </details>
        {/if}
        <!-- 연가 일수가 준비 중인 직종은 위 안내가 같은 말을 하므로 일반직용 도움말을 쓰지 않는다 -->
        {#if !annualOff}
          <p class="cap muted">
            {savingNone
              ? '성실 근무 가산(총 2일 이내)이 있으면 부여 일수를 직접 고쳐 주세요.'
              : `가산 연가가 있으면 부여 일수를 직접 고쳐 주세요. 저축연가는 더하지 않아요.${savingRule ? ' 저축연가는 저축연가 통장에 따로 넣어요.' : ''}`}
          </p>
        {/if}
        <p class="note" id="leave-reference">
          {screen
            ? `참고용 장부예요. 공식 기록은 ${josa(screen.recordSystem, '이', '가')} 기준이에요.`
            : annualOff
              ? '참고용 장부예요. 공식 기록은 소속 기관 인사시스템이 기준이에요.'
              : '참고용 장부예요. 공식 기록은 소속 기관 인사시스템(e-사람 등)이 기준이에요.'}
        </p>
      </div>
    </Win>

    <section
      class="win"
      id="leave-entry"
      style="grid-area:entry"
      bind:this={entryEl}
      aria-labelledby="leave-entry-title"
    >
      <header class="win-title">
        <Icon name="icon-plus" />
        <h2 id="leave-entry-title">연가 기록하기</h2>
      </header>
      <div class="win-body stack wide">
        <div class="picked" id="leave-picked" tabindex="-1" bind:this={pickedEl}>
          <span class="muted">고른 날</span>
          <strong>{md(selected)}</strong>
          {#if selected === view.today}<span class="tag blue">
              오늘
            </span>{:else if selected > view.today}<span class="tag">예정</span>{/if}
          {#if selectedHours > 0}<span class="tag gold">
              {formatLeaveHours(selectedHours, hpd)} 기록됨
            </span>{/if}
        </div>
        {#if !selectedIsWorkday}
          <p class="note">
            {selectedHoliday
              ? `이날은 공휴일(${selectedHoliday})이라`
              : `이날은 ${weekdayName(selected)}요일이라`} 연가를 쓰지 않아도 돼요. 달력에서 다른 날을
            골라 주세요.
          </p>
        {:else if !calendar.hasHolidayData(yearOf(selected))}
          <p class="note">
            {yearOf(selected)}년 공휴일이 아직 반영되지 않아, 이날이 공휴일인지는 확인하지 못했어요.
          </p>
        {/if}
        {#if savingRule}
          <div class="stack pool">
            <span class="cap muted" id="leave-pool-label">어디서 쓰나요</span>
            <ChipRadio
              options={poolOptions}
              value={pool}
              onchange={(v) => (pool = v)}
              labelledby="leave-pool-label"
              describedby="leave-pool-hint"
            />
            <span class="cap muted" id="leave-pool-hint">
              {savedSelected > 0
                ? pool === 'saved'
                  ? `저축연가 ${formatLeaveHours(savedSelected, hpd)} 중에서 써요.`
                  : `이날 쓸 수 있는 저축연가 ${formatLeaveHours(savedSelected, hpd)}`
                : savedEmptyHint}
            </span>
          </div>
        {/if}
        <div class="units">
          <button
            type="button"
            class="btn"
            class:primary={pickedKind === 'day'}
            aria-pressed={pickedKind === 'day'}
            onclick={() => choose('day')}
            disabled={!selectedIsWorkday}
          >
            1일
          </button>
          {#if !halfDayOff}
            <button
              type="button"
              class="btn"
              class:primary={pickedKind === 'am'}
              aria-pressed={pickedKind === 'am'}
              onclick={() => choose('am')}
              disabled={!selectedIsWorkday}
            >
              오전 반일
            </button>
            <button
              type="button"
              class="btn"
              class:primary={pickedKind === 'pm'}
              aria-pressed={pickedKind === 'pm'}
              onclick={() => choose('pm')}
              disabled={!selectedIsWorkday}
            >
              오후 반일
            </button>
          {/if}
        </div>
        {#if halfDayOff}<OffNote label="반일 연가" off={halfDayOff} id="leave-half-off" />{/if}
        <div class="field">
          <label for="leave-time-kind">시간 단위 기록 종류</label>
          <select
            id="leave-time-kind"
            class="input"
            bind:value={timeKind}
            onchange={() => choose(timeKind)}
          >
            <option value="hours">시간 연가</option>
            <option value="late">지각 (질병·부상 외)</option>
            <option value="early">조퇴 (질병·부상 외)</option>
            <option value="out">외출 (질병·부상 외)</option>
          </select>
        </div>
        <div class="hours">
          <Stepper
            id="leave-hours"
            label="시간"
            bind:value={hours}
            min={0}
            max={hpd}
            unit="시간"
            onchange={() => choose(timeKind)}
          />
          <Stepper
            id="leave-minutes"
            label="분"
            bind:value={minutes}
            min={0}
            max={59}
            unit="분"
            onchange={() => choose(timeKind)}
          />
          <button
            type="button"
            class="btn"
            class:primary={pickedKind === timeKind}
            aria-pressed={pickedKind === timeKind}
            onclick={() => choose(timeKind)}
            disabled={!selectedIsWorkday}
          >
            {kindLabel(timeKind, timeHours)} 선택
          </button>
        </div>
        <p class="cap muted">
          시간·분을 합쳐 기록해요. 질병·부상에 따른 병가는 여기에서 제외해 주세요.
        </p>
        <div class="field">
          <label for="leave-memo">메모 <span class="cap muted">선택</span></label>
          <input
            id="leave-memo"
            class="input"
            type="text"
            maxlength={LIMITS.memoMax}
            autocomplete="off"
            placeholder="예: 가족 여행"
            bind:value={memo}
            aria-describedby="leave-memo-hint"
          />
          <span class="hint cap" id="leave-memo-hint">
            이름이나 민감한 내용은 적지 마세요. 임용정보 패키지 파일에 그대로 담겨요.
          </span>
        </div>
        <div class="stack">
          <p class="cap" aria-live="polite">
            {pickedKind === null
              ? '연가 종류와 시간을 고른 뒤 적용해 주세요.'
              : `${formatMonthDay(selected)} · ${kindLabel(pickedKind, hoursOfKind(rules, pickedKind, timeHours))} · ${POOL_LABEL[pool]}`}
          </p>
          <button
            type="button"
            class="btn primary"
            id="leave-apply"
            disabled={!selectedIsWorkday || pickedKind === null}
            onclick={() => {
              if (pickedKind !== null) add(pickedKind);
            }}
          >
            연가 적용
          </button>
        </div>
        {#if message}<p class="note warn" role="alert">{message}</p>{/if}
        <div class="btn-row">
          <button
            type="button"
            class="btn small"
            onclick={() => select(firstWorkdayFrom(view.today))}
          >
            {todayIsWorkday ? '오늘로' : '가까운 근무일로'}
          </button>
          <button type="button" class="btn small" onclick={openRange}>
            <Icon name="icon-calendar" /> 여러 날 한꺼번에
          </button>
        </div>
      </div>
    </section>
    <!-- 저축연가 통장(#33): 기록하기 바로 다음(좁은 화면 grid-area: savings). 넓은 화면에서는 첫 열(가장 짧은 열) 끝 -->
    <SavingsWindow onEditGrant={openGrant} onYearEnd={openYearEnd} onPick={pickRecord} />
  </div>
  <div class="col">
    <Win title="달력" icon="icon-calendar" id="leave-calendar" area="calendar">
      <LeaveCalendar
        {month}
        {selected}
        onselect={select}
        onmonth={(m) => (month = m)}
        onconfirm={confirmPick}
      />
      {#if listYear !== leave.year}
        <p class="note">
          {listYear}년 날짜의 기록은 {listYear}년 장부에 들어가요. 위의 남은 연가는 {leave.year}년
          기준이에요.
        </p>
      {/if}
    </Win>

    <Win title="징검다리 찾기" icon="icon-bridge" id="leave-bridges" area="bridges">
      {#if bridges.length === 0}
        <p class="muted">가까운 징검다리 연휴가 없어요.</p>
      {:else}
        <ul class="bridges">
          {#each bridges as bridge (bridge.leaveDates.join())}
            <li class="well">
              <div class="kv">
                <strong>{bridge.totalDays}일 연휴</strong>
                <span class="cap muted">
                  <span class="nowrap">{md(bridge.from)}</span> ~
                  <span class="nowrap">{md(bridge.to)}</span>
                </span>
              </div>
              <p class="cap muted">
                {bridge.leaveDates.map((d) => md(d)).join(', ')}에 연가 {bridge.leaveDates.length}일
                · {bridge.holidayNames.join(', ')}
              </p>
              {#if bridge.alreadyTaken}
                <span class="tag gold">이미 기록함</span>
              {:else}
                <button
                  type="button"
                  class="btn small"
                  aria-label="{bridge.leaveDates.map((d) => md(d, false)).join('·')} 고르기"
                  onclick={() => pickBridge(bridge.leaveDates)}
                >
                  {bridge.leaveDates.length > 1 ? '이 날들 고르기' : '이 날 고르기'}
                </button>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
      <p class="cap muted">공휴일과 주말 사이에 낀 평일(1~2일)을 찾아요.</p>
    </Win>
  </div>
  <div class="col c3">
    <!-- 연가보상비 어림(#33): 좁은 화면에서는 저축연가 통장 다음(grid-area: comp), 넓은 화면에서는 기록 열 맨 위 -->
    <LeaveCompWindow onEditGrant={openGrant} onYearEnd={openYearEnd} />
    <Win title="기록" icon="icon-document" id="leave-records" area="records">
      {#snippet aside()}{listYear}년 · {yearRecords.length}건{/snippet}
      {#if yearRecords.length === 0}
        <p class="muted">
          {listYear}년 기록이 아직 없어요. 달력에서 날짜를 고르고 "1일"을 눌러 보세요.
        </p>
      {:else}
        <ul class="records">
          {#each shownRecords as record (record.id)}
            <li>
              <div class="grow stack">
                <span>
                  {formatKorean(record.date)}
                  {#if record.date > view.today}<span class="tag">예정</span>{/if}
                  {#if record.pool === 'saved'}<span class="tag gold">저축</span>{/if}
                </span>
                <span class="cap muted">
                  {kindLabel(record.kind, record.hours)}{record.memo ? ` · ${record.memo}` : ''}
                </span>
              </div>
              {#if record.pool === 'saved' || canMoveToSaved(record.date, record.hours)}
                <button
                  type="button"
                  class="btn small pool-switch"
                  onclick={() =>
                    switchPool(
                      record.id,
                      record.pool === 'saved' ? 'annual' : 'saved',
                      record.date,
                      record.hours,
                    )}
                  aria-label="{formatMonthDay(record.date)} 기록을 {record.pool === 'saved'
                    ? '올해 연가로'
                    : '저축연가로'} 바꾸기"
                >
                  {record.pool === 'saved' ? '올해 연가로' : '저축연가로'}
                </button>
              {/if}
              <button
                type="button"
                class="btn small"
                onclick={() => remove(record.id)}
                aria-label="{formatMonthDay(record.date)} 기록 지우기"
              >
                <Icon name="icon-trash" />
              </button>
            </li>
          {/each}
        </ul>
        {#if yearRecords.length > shownRecords.length}
          <button
            type="button"
            class="btn small more"
            onclick={() => (recordLimit += RECORDS_STEP)}
          >
            더 보기 <span class="cap">({yearRecords.length - shownRecords.length}건 더)</span>
          </button>
        {/if}
      {/if}
    </Win>

    <Win title="월별 사용" icon="icon-list" id="leave-months" area="months">
      {#snippet aside()}{leave.year}년{/snippet}
      <div
        class="months"
        role="img"
        aria-label="월별 연가 사용. {leave.byMonth
          .map((h, i) => `${i + 1}월 ${formatLeaveHours(h, hpd)}`)
          .join(', ')}"
      >
        {#each leave.byMonth as h, i (i)}
          <div class="m">
            <!-- '4시간'은 좁은 막대에서 '4시/간'으로 쪼개지지 않게 숫자와 단위를 두 줄로 나눠 적는다 -->
            <span class="cap val" aria-hidden="true">
              {#if h > 0 && h < hpd}
                {#if minutesOf(h) < 60}
                  <span>{minutesOf(h)}</span><span class="unit">분</span>
                {:else if minutesOf(h) % 60 === 0}
                  <span>{Math.floor(h)}</span><span class="unit">시간</span>
                {:else}
                  <span>{Math.floor(h)}시간</span><span>{minutesOf(h) % 60}분</span>
                {/if}
              {:else}{formatMonthBarValue(h, hpd)}{/if}
            </span>
            <i style="height:{Math.round((h / maxMonthHours) * 60)}px" class:zero={h === 0}></i>
            <span class="cap muted">{i + 1}</span>
          </div>
        {/each}
      </div>
      <p class="cap muted">
        {busiestMonthText(leave.byMonth, hpd)}
      </p>
    </Win>

    <!-- 해당이 있을 때만 보인다. 연가를 적는 흐름(올해 연가·기록하기·달력)을 밀어내지 않게
         넓은 화면에서는 기록 열(가장 짧은 열)에, 좁은 화면에서는 달력 다음(grid-area: long)에 둔다 -->
    <LongLeaveWindow />
  </div>
  <section class="about">
    <p class="note" id="leave-about">
      {#if annualOff}
        이 직종의 연가 일수는 계산하지 않고 직접 넣은 값을 써요. 휴직·결근 공제와 병가·공가·특별휴가
        기록은 다루지 않아요.
      {:else}
        연가 일수는 재직기간으로만 계산하고({isAvailable(career.leave.annual)
          ? cite(career.leave.annual.source)
          : ''}), 휴직·결근 공제와 병가·공가·특별휴가 기록은 다루지 않아요.
      {/if}
      {#if view.leaveProrated}
        올해는 정년퇴직하는 해라 퇴직일까지 근무하는 개월 수만큼만 계산했어요({cite(
          rules.firstYear.source,
          true,
        )}).
      {/if}
    </p>
    {#if view.leaveCompensationOff}
      <OffNote label="연가보상비" off={view.leaveCompensationOff} id="leave-compensation-off" />
    {/if}
    {#if savingOff}
      <OffNote label="저축연가" off={savingOff} id="leave-saving-off" />
    {/if}
    {#if career.track.leaveNote}
      <p class="note" id="leave-track-note">{career.track.leaveNote}</p>
    {/if}
    {#each career.track.notes ?? [] as note, i (i)}
      <p class="cap muted">{note}</p>
    {/each}
    {#if advance}
      <details class="cap" id="leave-advance">
        <summary>
          미리 쓸 수 있는 연가({lawOf(advance.source.law)}
          {advance.source.article})
        </summary>
        <table class="advance">
          <thead><tr><th scope="col">재직기간</th><th scope="col">최대</th></tr></thead>
          <tbody>
            {#each advance.tiers as tier (tier.fromMonths)}
              <tr><td>{bandText(tier)}</td><td class="num">{tier.days}일</td></tr>
            {/each}
          </tbody>
        </table>
        {#if advance.source.note}<p class="muted">{advance.source.note}</p>{/if}
      </details>
    {:else if !isAvailable(career.leave.advance)}
      <OffNote label="연가 미리 쓰기" off={career.leave.advance} />
    {/if}
  </section>
</div>

{#if showGrant}
  <Modal
    title={annualOff ? '올해 부여 일수 넣기' : '올해 부여 일수 고치기'}
    icon="icon-pencil"
    onclose={() => (showGrant = false)}
  >
    <div class="stack wide">
      <p>
        {annualOff
          ? '이 직종의 연가 일수는 아직 계산하지 않아요. 소속 기관 인사시스템에 나온 올해 연가 일수를 그대로 넣어 주세요.'
          : savingNone
            ? `성실 근무 가산 연가(총 2일 이내), 휴직에 따른 공제처럼 계산으로 알 수 없는 사정이 있으면 ${(screen?.recordSystem ?? '소속 기관 인사시스템').replace(/\(.*\)$/, '')}에 나온 일수를 그대로 넣어 주세요.`
            : `가산 연가나 휴직에 따른 공제처럼 계산으로 알 수 없는 사정이 있으면 ${screen ? screen.recordSystem.replace(/\(.*\)$/, '') : 'e-사람'}에 나온 올해 연가 일수를 넣어 주세요. 저축연가는 더하지 않아요.${savingRule ? ' 저축연가는 저축연가 통장에 따로 넣어요.' : ''}`}
      </p>
      <div class="grant">
        <Stepper id="grant-days" label="일" bind:value={grantDays} min={0} max={60} unit="일" />
        <Stepper
          id="grant-hours"
          label="시간"
          bind:value={grantHours}
          min={0}
          max={hpd - 1}
          unit="시간"
        />
      </div>
      {#if !annualOff}
        <p class="cap muted">재직기간으로 계산한 값: {formatLeaveHours(leave.autoHours, hpd)}</p>
        <p class="cap" id="grant-compare">{grantCompare}</p>
      {/if}
      <p class="cap muted" id="grant-year">
        {leave.year}년에만 써요. 다음 해에는 {annualOff
          ? '그 해 일수를 다시 넣어 주세요.'
          : '다시 재직기간으로 자동 계산해요.'}
      </p>
    </div>
    {#snippet actions()}
      {#if leave.overridden}
        <button type="button" class="btn" onclick={resetGrant}>
          {annualOff ? '넣은 값 지우기' : '자동 계산으로 되돌리기'}
        </button>
      {/if}
      <button type="button" class="btn primary" data-autofocus onclick={saveGrant}>저장</button>
    {/snippet}
  </Modal>
{/if}

{#if yearEnd !== null}
  <YearEndDialog year={yearEnd} onclose={() => (yearEnd = null)} />
{/if}

{#if showRange}
  <Modal title="여러 날 한꺼번에" icon="icon-calendar" onclose={() => (showRange = false)}>
    <div class="stack wide">
      <DateInput id="range-from" label="첫날" bind:value={rangeFrom} />
      <DateInput
        id="range-to"
        label="마지막 날"
        bind:value={rangeTo}
        min={rangeFrom || undefined}
      />
      {#if rangeFrom && rangeTo && rangeTo < rangeFrom}
        <p class="note warn" role="alert">마지막 날이 첫날보다 앞이에요.</p>
      {:else if rangeFrom && rangeTo}
        <p class="note">
          토요일·일요일·공휴일과 이미 기록한 날은 빼고 근무일 <strong>
            {rangeDays.length}일
          </strong>을 하루 연가로 기록해요.
        </p>
      {/if}
      {#if savingRule && pool === 'saved'}
        <p class="cap" id="range-pool">저축연가에서 써요(기록하기 창에서 고른 대로).</p>
      {/if}
      {#if rangeShort}<p class="note warn" role="alert">{rangeShort}</p>{/if}
      {#if memo.trim()}
        <p class="cap muted" id="range-memo">메모 "{memo.trim()}"도 날마다 함께 적어요.</p>
      {/if}
    </div>
    {#snippet actions()}
      <button type="button" class="btn" onclick={() => (showRange = false)}>취소</button>
      <button
        type="button"
        class="btn primary"
        onclick={saveRange}
        disabled={rangeDays.length === 0 || rangeShort !== ''}
      >
        {rangeDays.length}일 기록
      </button>
    {/snippet}
  </Modal>
{/if}

<style>
  .page {
    display: grid;
    gap: 9px;
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      'summary'
      'entry'
      'savings'
      'comp'
      'calendar'
      'long'
      'records'
      'months'
      'bridges'
      'about';
    align-items: start;
  }
  dl,
  dt,
  dd {
    margin: 0;
  }
  .picked {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
  }
  .pool {
    gap: 3px;
  }
  .pool-switch {
    white-space: nowrap;
  }
  .units {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 3px;
  }
  .units .btn {
    min-height: 54px;
    padding-left: 3px;
    padding-right: 3px;
  }
  .hours {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 9px;
  }
  .grant {
    display: flex;
    flex-wrap: wrap;
    gap: 12px;
  }
  .months {
    display: grid;
    grid-template-columns: repeat(12, minmax(0, 1fr));
    gap: 3px;
    align-items: end;
    min-height: 102px;
  }
  .m {
    display: grid;
    justify-items: center;
    align-content: end;
    gap: 3px;
    height: 100%;
  }
  .m i {
    width: 100%;
    max-width: 24px;
    min-height: 3px;
    background: var(--good-fill);
    box-shadow: inset 0 3px 0 0 rgba(255, 255, 255, 0.28);
  }
  .m i.zero {
    background: var(--panel-2);
    box-shadow: none;
  }
  .val {
    display: grid;
    justify-items: center;
    min-height: 18px;
    line-height: 15px;
  }
  .val .unit {
    font-size: 11px;
    white-space: nowrap;
  }
  .records {
    display: grid;
    gap: 3px;
  }
  .more {
    margin-top: 9px;
  }
  .records li {
    display: flex;
    align-items: center;
    gap: 9px;
    padding: 6px 3px 6px 9px;
    background: var(--panel-2);
  }
  .bridges {
    display: grid;
    gap: 9px;
    margin-bottom: 9px;
  }
  .bridges li {
    display: grid;
    gap: 6px;
    justify-items: start;
  }
  .bridges .kv {
    width: 100%;
  }
  .advance {
    border-collapse: collapse;
    margin: 6px 0;
  }
  .advance th,
  .advance td {
    padding: 3px 12px 3px 0;
    text-align: left;
    font-weight: 400;
  }
  .basis summary {
    cursor: pointer;
    min-height: 44px;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  /* display:flex 가 기본 펼침 표시를 지우므로 글자로 둔다(낭독은 details 의 펼침 상태가 맡는다) */
  .basis summary::before {
    content: '▶';
    font-size: 11px;
  }
  .basis[open] summary::before {
    content: '▼';
  }
  .gaps {
    display: grid;
    gap: 3px;
    padding-left: 18px;
    list-style: disc;
  }
  #leave-advance summary {
    cursor: pointer;
    min-height: 44px;
    display: flex;
    align-items: center;
  }
  .about {
    grid-area: about;
    display: grid;
    gap: 9px;
  }
  .col {
    display: contents;
  }
  /* 좁은 폭에서는 달력 창의 좌우 여백을 줄여 날짜 칸 폭(44px 이상)을 확보한다 */
  :global(#leave-calendar > .win-body) {
    padding-left: 6px;
    padding-right: 6px;
  }
  /* 두 열 배치는 달력 열이 날짜 칸 44px 을 담을 수 있는 폭(860px)부터 쓴다.
     그보다 좁은 태블릿 폭에서는 한 열로 두어 달력이 넉넉하게 들어가게 한다. */
  @media (min-width: 860px) {
    .page {
      gap: 12px;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      grid-template-areas: none;
    }
    .col {
      display: grid;
      gap: 12px;
      min-width: 0;
      align-content: start;
    }
    .col :global(.win) {
      grid-area: auto !important;
    }
    .c3 {
      grid-column: 1 / -1;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      align-items: start;
    }
    .about {
      grid-area: auto;
      grid-column: 1 / -1;
    }
  }
  /* 세 열은 가운데 달력 열이 날짜 칸 44px 을 담을 수 있는 폭(1200px)부터 */
  @media (min-width: 1200px) {
    .page {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr) minmax(0, 1fr);
    }
    .c3 {
      grid-column: auto;
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
