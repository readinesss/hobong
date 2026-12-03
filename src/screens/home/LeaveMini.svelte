<script lang="ts">
  import { nav } from '../../lib/app/nav.svelte.ts';
  import { view } from '../../lib/app/view.svelte.ts';
  import { leaveBalance } from '../../lib/app/format.ts';
  import { formatLeaveHours } from '../../lib/calc/leave.ts';
  import { formatDetailedDuration } from '../../lib/calc/duration.ts';
  import { dayText } from '../../lib/app/leave-comp-copy.ts';
  import { isAvailable } from '../../lib/rules/index.ts';
  import type { Unavailable } from '../../lib/rules/types.ts';
  import OffNote from '../../lib/ui/OffNote.svelte';
  import Progress from '../../lib/ui/Progress.svelte';
  import Win from '../../lib/ui/Win.svelte';

  const leave = $derived(view.leave);
  const hpd = $derived(leave.hoursPerDay);
  const allocation = $derived(view.leaveAvailable);
  const balance = $derived(
    leaveBalance(allocation.availableHours, leave.grantedHours, leave.rate, hpd),
  );
  const hasAllocation = $derived(allocation.compHours > 0 || allocation.savingHours > 0);
  const balanceLabel = $derived(
    hasAllocation ? (balance.over ? '배정 초과' : '사용 가능 연가') : balance.label,
  );
  /** 연가 일수 계산이 꺼진 직종(준비 중): 직접 넣기 전에는 남은·초과 숫자를 보이지 않는다(Q4) */
  const annualOff = $derived(
    isAvailable(view.careerRules.leave.annual)
      ? null
      : (view.careerRules.leave.annual as unknown as Unavailable),
  );

  function openGrant() {
    nav.editGrantRequested = true;
    nav.go('leave');
  }
  function openYearEnd() {
    nav.yearEndRequested = true;
    nav.go('leave');
  }
  /** 저축연가 통장에 넣은 것이 있으면 한 줄(#33). 남은 것이 없어도 넣은 사람에게는 0을 보인다 */
  const saved = $derived(view.savings && view.savings.lots.length > 0 ? view.savings : null);
</script>

{#snippet savedLine()}
  {#if saved}
    <p class="kv cap" id="leave-mini-saved">
      <span>저축연가</span>
      <span>
        {formatLeaveHours(saved.availableHours, hpd)}{saved.pendingHours > 0 && saved.nextFrom
          ? ` · ${dayText(saved.nextFrom)}부터 ${formatLeaveHours(saved.pendingHours, hpd)} 더`
          : ''}
      </span>
    </p>
  {/if}
{/snippet}

<Win title="연가" icon="icon-palm" id="leave-mini" area="leave">
  {#snippet aside()}{leave.year}년{/snippet}
  <div class="stack wide">
    {#if leave.needsManualGrant}
      <div class="kv">
        <span>사용</span>
        <strong class="big">{formatLeaveHours(leave.usedHours, hpd)}</strong>
      </div>
      {#if leave.plannedHours > 0}
        <p class="cap muted">(예정 {formatLeaveHours(leave.plannedHours, hpd)} 포함)</p>
      {/if}
      <p class="note" id="leave-mini-manual">올해 부여 일수를 넣으면 남은 연가를 셀 수 있어요.</p>
      {#if annualOff}<OffNote label="연가 일수" off={annualOff} />{/if}
      {@render savedLine()}
      <div class="btn-row">
        <button type="button" class="btn" onclick={openGrant}>부여 일수 넣기</button>
        <button type="button" class="btn" onclick={() => nav.go('leave')}>연가 장부 열기</button>
      </div>
    {:else}
      <div class="kv">
        <span>{balanceLabel}</span>
        <span>
          <strong class="big" class:warn={balance.over}>
            {formatDetailedDuration(Math.abs(allocation.availableHours), hpd)}
          </strong>
          <span class="cap muted">/ {formatLeaveHours(leave.grantedHours, hpd)}</span>
        </span>
      </div>
      {#if hasAllocation}
        <div class="stack cap" id="leave-mini-allocation">
          <div class="kv">
            <span>차감 전 잔여</span>
            <span>{formatLeaveHours(leave.remainingHours, hpd)}</span>
          </div>
          <div class="kv">
            <span>보상 예정</span>
            <span>{formatLeaveHours(allocation.compHours, hpd)}</span>
          </div>
          <div class="kv">
            <span>올해 말 저축 예정</span>
            <span>{formatLeaveHours(allocation.savingHours, hpd)}</span>
          </div>
        </div>
      {/if}
      <Progress
        value={leave.rate}
        label="올해 연가 사용률"
        valueText={leave.grantedHours > 0 ? `${balance.rateText} 사용` : '부여된 연가 없음'}
        cells={Math.max(4, Math.min(24, Math.round(leave.grantedHours / hpd)))}
      />
      <p class="cap muted">
        {formatLeaveHours(leave.usedHours, hpd)} 사용{leave.plannedHours > 0
          ? ` (예정 ${formatLeaveHours(leave.plannedHours, hpd)} 포함)`
          : ''} · 사용률 {balance.rateText}
      </p>
      {#if leave.overridden && !annualOff && leave.grantedHours !== leave.autoHours}
        <!-- 넣은 부여 일수를 자동 계산과 구분한다(#47). 연가 화면과 같은 view.leave 를 읽는다 -->
        <p class="cap muted" id="leave-mini-grant">
          부여는 직접 넣은 값이에요 · 자동 계산 {formatLeaveHours(leave.autoHours, hpd)}
        </p>
      {/if}
      {@render savedLine()}
      <button type="button" class="btn wide" onclick={() => nav.go('leave')}>연가 장부 열기</button>
    {/if}
    {#if view.yearEndPrompt}
      <button type="button" class="btn wide" onclick={openYearEnd} id="leave-mini-year-end">
        {view.yearEndYear}년 연말 정리 해 보기
      </button>
    {/if}
  </div>
</Win>
