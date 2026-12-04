<script lang="ts">
  import Money from '../../lib/ui/Money.svelte';
  import { clock } from '../../lib/app/clock.svelte.ts';
  import {
    appendLedger,
    contractPayEstimate,
    weeklyWorkMinutes,
    manualLeaveBalance,
    recordedPay,
    voidLedger,
    type LedgerKind,
    type WorkRecord,
  } from '../../lib/character/life.ts';

  let {
    work,
    onapply,
  }: { work: WorkRecord; onapply: (expected: WorkRecord, next: WorkRecord) => boolean } = $props();
  let kind = $state<LedgerKind>('leave');
  let plannedDays = $state<number | undefined>();
  const estimate = $derived(contractPayEstimate(work, plannedDays ?? null));
  let day = $state('');
  let amount = $state<number | undefined>();
  let note = $state('');
  let notice = $state('');
  let pendingVoid = $state<{ index: number; snapshot: string } | null>(null);
  const labels: Record<LedgerKind, string> = {
    leave: '휴가 사용',
    leaveCredit: '확인된 휴가 증가',
    pay: '실제 지급 급여',
  };
  const balance = $derived(manualLeaveBalance(work, clock.today));

  function cancelRecord() {
    if (!pendingVoid || pendingVoid.snapshot !== JSON.stringify(work)) {
      notice = '기록이 달라졌어요. 다시 확인해 주세요.';
      pendingVoid = null;
      return;
    }
    const next = voidLedger(work, pendingVoid.index);
    if (next && onapply(work, next)) {
      notice = '원문을 남기고 취소 처리했어요.';
      pendingVoid = null;
    } else notice = '기록을 취소하지 못했어요.';
  }

  function add() {
    if (day && day > clock.today) {
      notice = '실제 기록에는 미래 날짜를 입력할 수 없어요.';
      return;
    }
    const next = appendLedger(work, { day: day || clock.today, kind, amount: amount ?? 0, note });
    if (!next || !onapply(work, next)) {
      notice = '날짜·금액·시간·저장 상태를 확인해 주세요.';
      return;
    }
    amount = undefined;
    note = '';
    notice = '기록을 추가했어요. 저장 상태는 생활 화면에서 확인해 주세요.';
  }
</script>

<details class="stack">
  <summary>실제 급여·휴가 원장</summary>
  <p>확인한 휴가 잔액: {work.leave === null ? '미확인' : work.leave + '분'}</p>
  <p>확인일: {work.leaveAt || '미확인'}</p>
  {#if work.initialGrant !== null && work.initialUsed !== null}
    <p>초기 부여 {work.initialGrant}분 · 초기 사용 {work.initialUsed}분</p>
  {/if}
  <details class="stack">
    <summary>계약 급여 참고 계산</summary>
    <p>
      주 근무계획: {weeklyWorkMinutes(work) ?? '미확인'}{weeklyWorkMinutes(work) === null
        ? ''
        : '분'}
    </p>
    {#if work.payUnit === 'hour' || work.payUnit === 'day'}
      <label class="stack">
        이번 달 가정 근무일수
        <input class="input" type="number" min="0" max="31" bind:value={plannedDays} />
      </label>
    {/if}
    <p>계약 급여 참고액: <Money value={estimate} /></p>
    <p class="cap muted">
      입력한 일정과 계약단가의 단순 환산이에요. 주휴·가산·세금·보험·실제 지급액은 포함하지 않아요.
    </p>
  </details>
  <p>기록된 실제 지급액 합계: <Money value={recordedPay(work, clock.today)} /> (오늘까지)</p>
  <p>오늘 기준 기록 반영 잔액: {balance === null ? '미확인' : balance + '분'}</p>
  {#if balance !== null && balance < 0}
    <p class="note warn">음수 잔액이에요. 실제 기록과 확인일을 다시 확인해 주세요.</p>
  {/if}
  <p class="cap muted">
    확인일 당일까지의 사용은 이미 잔액에 포함된 것으로 보고 이후 기록만 더하거나 빼요. 자동 연차
    발생이나 법정 수당 계산은 하지 않아요.
  </p>
  <label class="stack">
    기록 종류
    <select class="input" bind:value={kind}>
      <option value="leave">휴가 사용</option>
      <option value="leaveCredit">확인된 휴가 증가</option>
      <option value="pay">실제 지급 급여</option>
    </select>
  </label>
  <label class="stack">
    기록 날짜 (비우면 오늘)
    <input class="input" type="date" bind:value={day} />
  </label>
  <label class="stack">
    {kind === 'pay' ? '지급 금액 (원)' : '휴가 시간 (분)'}
    <input
      class="input"
      type="number"
      min="1"
      max={kind === 'pay' ? 1000000000 : 10000000}
      bind:value={amount}
    />
  </label>
  <label class="stack">
    메모 (선택)
    <input class="input" maxlength="100" bind:value={note} />
  </label>
  <button type="button" class="btn" onclick={add}>실제 기록 추가</button>
  <p role="status">{notice}</p>
  <p class="cap muted">최근 입력 20건 · 전체 {work.ledger.length}건은 생활 기록에 보관해요.</p>
  {#each work.ledger.slice(-20).reverse() as entry, i (i)}
    <p>
      {entry.voided ? '[취소] ' : ''}{entry.day > clock.today ? '[미래 기록] ' : ''}{entry.day} · {labels[
        entry.kind
      ]}
      · {#if entry.kind === 'pay'}<Money
          value={entry.amount}
        />{:else}{entry.amount.toLocaleString()}분{/if}
      {entry.note}
    </p>
    {#if !entry.voided}
      <button
        type="button"
        class="btn small"
        onclick={() =>
          (pendingVoid = { index: work.ledger.length - 1 - i, snapshot: JSON.stringify(work) })}
      >
        이 기록 취소
      </button>
    {/if}
  {/each}
  {#if pendingVoid}
    <p class="note warn">원본을 남기고 취소할까요? 합계에서 제외돼요.</p>
    <button type="button" class="btn" onclick={cancelRecord}>취소 기록 확인</button>
    <button type="button" class="btn" onclick={() => (pendingVoid = null)}>그대로 두기</button>
  {/if}
</details>
