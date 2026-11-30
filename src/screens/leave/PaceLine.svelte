<script lang="ts">
  /**
   * 남은 연가 소진 페이스 한 줄(#57): '남은 12일, 주 1일씩 쓰면 12월 18일에 다 써요'.
   *
   * - 셈은 calc/leave-pace.ts(근무일은 Calendar, 연말에 남는 날은 leave-bank 의 yearEndSplit).
   * - 페이스(주 1일·주 2일·월 2일)는 이 기기 편의 값(prefs.leavePace)에 기억한다. 사용자 데이터에는 넣지 않는다.
   * - 놓아 본 날은 징검돌(작은 네모)로 보인다. 아무것도 기록하지 않는 참고용 계획이다.
   * - 페이스를 바꿀 때만 한 줄을 한 번 읽는다(aria-live 는 요약 한 줄).
   */
  import { formatLeaveHours } from '../../lib/calc/leave.ts';
  import {
    LEAVE_PACES,
    PACE_LABEL,
    paceYearEnd,
    planLeavePace,
    slowestFinishingPace,
    type LeavePace,
  } from '../../lib/calc/leave-pace.ts';
  import { formatMonthDay, formatYmd, yearOf, type Ymd } from '../../lib/calc/date.ts';
  import { prefs } from '../../lib/app/prefs.svelte.ts';
  import { calendar, view } from '../../lib/app/view.svelte.ts';
  import { isAvailable } from '../../lib/rules/index.ts';
  import ChipRadio from '../../lib/ui/ChipRadio.svelte';

  /** 징검돌을 이만큼까지만 그린다(나머지는 '외 N일') — 화면 배치의 값이다 */
  const STONES_MAX = 24;

  const leave = $derived(view.leave);
  const hpd = $derived(leave.hoursPerDay);
  const career = $derived(view.careerRules);
  let pace = $state<LeavePace>(prefs.leavePace ?? 'week1');
  let live = $state('');

  const yearEndDate = $derived(formatYmd({ y: leave.year, m: 12, d: 31 }));
  /** 올해 정년퇴직한다(연말 정리 대화상자와 같은 판정: 그 해 저축 없음) */
  const retiring = $derived(view.retireDate !== null && yearOf(view.retireDate) === leave.year);
  /** 마감일: 12월 31일, 그 전에 퇴직하면 퇴직일 */
  const until = $derived<Ymd>(
    retiring && view.retireDate && view.retireDate < yearEndDate ? view.retireDate : yearEndDate,
  );
  const base = $derived({
    cal: calendar,
    today: view.today,
    until,
    remainingHours: leave.remainingHours,
    hoursPerDay: hpd,
    taken: new Set(view.data.leave.records.map((r) => r.date)),
  });
  const plan = $derived(planLeavePace({ ...base, pace }));
  /** 이 페이스로 못 다 쓰면, 다 쓸 수 있는 가장 느린 다른 페이스 */
  const faster = $derived(plan.leftDays > 0 ? slowestFinishingPace(base) : null);
  const stored = $derived(view.data.leave.years[String(leave.year)] ?? null);
  const comp = $derived(isAvailable(career.leave.compensation) ? career.leave.compensation : null);
  const saving = $derived(isAvailable(career.leave.saving) ? career.leave.saving : null);
  const split = $derived(
    paceYearEnd({
      plan,
      grantedHours: leave.grantedHours,
      usedHours: leave.usedHours,
      hoursPerDay: hpd,
      unpaidDays: stored?.unpaidDays ?? null,
      capDays: stored?.capDays ?? null,
      compMaxDays: comp?.maxDays ?? null,
      retiringThisYear: retiring,
      autoCarryUnderDay: saving?.autoCarryUnderDay ?? null,
    }),
  );
  const show = $derived(!leave.needsManualGrant && !view.retired && plan.days > 0);
  const day = (d: Ymd) => formatMonthDay(d, false);
  const untilText = $derived(until !== yearEndDate ? `퇴직일(${day(until)})` : day(until));
  const plannedNote = $derived(leave.plannedHours > 0 ? '(예정 기록은 빼고)' : '');

  const line = $derived.by(() => {
    const label = PACE_LABEL[pace];
    if (plan.finishOn)
      return `남은 ${plan.days}일${plannedNote}, ${label}씩 쓰면 ${day(plan.finishOn)}에 다 써요.`;
    if (plan.planned.length === 0)
      return `남은 ${plan.days}일${plannedNote}, ${untilText}까지 남은 근무일이 없어 이 페이스로는 쓸 날이 없어요.`;
    return `남은 ${plan.days}일${plannedNote}, ${label}씩이면 ${untilText}까지 ${plan.planned.length}일만 쓰고 ${plan.leftDays}일이 남아요.`;
  });
  /** 못 다 쓸 때의 부드러운 안내(연말 정리의 보상·저축) */
  const advice = $derived.by<string[]>(() => {
    if (plan.leftDays <= 0) return [];
    const out: string[] = [];
    if (faster && faster.finishOn)
      out.push(`${PACE_LABEL[faster.pace]}씩이면 ${day(faster.finishOn)}에 다 쓸 수 있어요.`);
    if (!split) {
      out.push('남는 날을 어떻게 하는지는 소속 기관의 기준을 확인해 주세요.');
      return out;
    }
    if (split.lapseUnpaidDays > 0)
      out.push(
        `넣어 둔 '보상하지 않는 일수' 안에서 ${split.lapseUnpaidDays}일이 남아, 그 날은 보상도 저축도 안 될 수 있어요.`,
      );
    else if (split.unknownUnpaid)
      out.push(
        '기관이 정한 권장 연가(보상하지 않는 일수)가 있으면 그 안에서 남는 날은 보상도 저축도 안 돼요. 연말 정리 전에 확인해 두면 좋아요.',
      );
    if (split.poolDays > 0)
      out.push(
        saving && !retiring
          ? '그 밖의 남는 날은 연말 정리에서 보상받거나 저축할 수 있어요(기관 기준에 따라 달라요).'
          : '그 밖의 남는 날은 연말 정리에서 보상을 볼 수 있어요(기관 기준에 따라 달라요).',
      );
    return out;
  });

  const stones = $derived(plan.planned.slice(0, STONES_MAX));
  const moreStones = $derived(plan.planned.length - stones.length);
  /** 징검돌 사이의 달 바뀜 표시('12월') */
  const monthMark = (i: number) => {
    const d = stones[i] as Ymd;
    const prev = i > 0 ? (stones[i - 1] as Ymd) : null;
    return prev === null || prev.slice(0, 7) !== d.slice(0, 7) ? `${Number(d.slice(5, 7))}월` : '';
  };

  function choose(next: LeavePace) {
    pace = next;
    prefs.set({ leavePace: next });
    // 바꾼 뒤의 한 줄을 한 번 읽는다(파생 값은 읽을 때 새로 셈한다)
    live = line;
  }
</script>

{#if show}
  <section class="pace stack" id="leave-pace" aria-labelledby="leave-pace-title">
    <div class="head">
      <h3 class="cap" id="leave-pace-title">남은 연가 쓰기 페이스</h3>
      <span class="tag">참고용</span>
    </div>
    <ChipRadio
      options={LEAVE_PACES.map((p) => ({ value: p, label: PACE_LABEL[p] }))}
      value={pace}
      onchange={choose}
      labelledby="leave-pace-title"
    />
    <p id="leave-pace-line">{line}</p>
    <p class="sr-only" role="status" aria-live="polite">{live}</p>
    {#if stones.length > 0}
      <div class="river" aria-hidden="true">
        <ol class="stones">
          {#each stones as d, i (d)}
            <li class:gap={monthMark(i) !== ''}>
              {#if monthMark(i)}<span class="month">{monthMark(i)}</span>{/if}
              <span class="stone" title={formatMonthDay(d)}>{Number(d.slice(8, 10))}</span>
            </li>
          {/each}
          {#if moreStones > 0}<li class="more">외 {moreStones}일</li>{/if}
          {#each Array.from({ length: Math.min(plan.leftDays, 6) }, (_, k) => k) as k (k)}
            <li><span class="stone left"></span></li>
          {/each}
          {#if plan.leftDays > 6}<li class="more">+{plan.leftDays - 6}</li>{/if}
        </ol>
      </div>
      <p class="sr-only">
        놓아 본 날: {plan.planned.map((d) => formatMonthDay(d)).join(', ')}.
      </p>
    {/if}
    {#if advice.length > 0}
      <div class="note warn stack" id="leave-pace-advice">
        {#each advice as text, i (i)}<p class="cap">{text}</p>{/each}
      </div>
    {/if}
    <p class="cap muted">
      내일부터 근무일(주말·공휴일 빼고, 이미 기록한 날 빼고)에 쉬는 날과 붙은 날부터 놓아 봤어요.
      {plan.extraHours > 0
        ? `하루가 안 되는 ${formatLeaveHours(plan.extraHours, hpd)}은 시간 연가로 따로 써요. `
        : ''}기록하지는 않아요.
      {plan.holidaysKnown ? '' : `${leave.year}년 공휴일이 아직 반영되지 않아 주말만 빼고 셌어요.`}
    </p>
  </section>
{/if}

<style>
  .pace {
    border-top: var(--u) dashed var(--panel-2);
    padding-top: 9px;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 9px;
  }
  .head h3 {
    margin: 0;
  }
  /* 물길 위의 징검돌(픽셀 네모). 놓지 못한 날은 테두리만 있는 돌 */
  .river {
    background: var(--stage);
    padding: 6px;
  }
  .stones {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: 6px;
  }
  .stones li {
    display: grid;
    justify-items: center;
    gap: 2px;
  }
  .stones li.gap {
    margin-left: 6px;
  }
  .month {
    font-family: var(--font-cap);
    font-size: 11px;
    color: var(--ink-2);
  }
  .stone {
    display: grid;
    place-items: center;
    width: 26px;
    height: 22px;
    font-family: var(--font-cap);
    font-size: 11px;
    background: var(--btn);
    color: var(--ink);
    box-shadow: var(--frame);
    margin: var(--u);
  }
  .stone.left {
    background: transparent;
    box-shadow:
      0 calc(var(--u) * -1) 0 0 var(--ink-2),
      0 var(--u) 0 0 var(--ink-2),
      calc(var(--u) * -1) 0 0 0 var(--ink-2),
      var(--u) 0 0 0 var(--ink-2);
    opacity: 0.6;
  }
  .more {
    font-family: var(--font-cap);
    font-size: 11px;
    color: var(--ink-2);
    align-self: center;
  }
</style>
