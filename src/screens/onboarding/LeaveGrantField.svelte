<script lang="ts">
  /**
   * 첫 입력의 '올해 연가 (선택)'(#47): 인사기록에 나온 올해 부여 일수를 넣는 짧은 칸. 기본은 넣지 않음(자동 계산).
   * 말을 거는 방식의 확인 단계와 한 번에 쓰기 폼이 같은 초안(draft.leaveGrantDays)을 함께 쓴다.
   * 넣은 값은 연가 화면의 '부여 일수 고치기'와 같은 저장값(leave.grantOverrideHours 의 올해 칸)이 된다(Welcome → createProfile).
   */
  import { tick } from 'svelte';
  import type { ProfileDraft } from '../../lib/app/draft.svelte.ts';
  import { yearOf } from '../../lib/calc/date.ts';
  import { isAvailable } from '../../lib/rules/index.ts';
  import { fillLine, TALK } from '../../lib/talk.ts';
  import Icon from '../../lib/ui/Icon.svelte';
  import Stepper from '../../lib/ui/Stepper.svelte';

  interface Props {
    draft: ProfileDraft;
    /** 칸 id 의 앞머리(대화 'tk', 폼 'pf') */
    prefix: string;
  }
  let { draft: d, prefix }: Props = $props();

  const T = TALK.leaveGrant;
  const auto = $derived(d.autoLeaveDays);
  /** 연가 일수 규정 자체가 꺼진 직종(준비 중)인지 — 임용일을 아직 모르는 것과 가른다 */
  const annualOff = $derived(!isAvailable(d.career.leave.annual));
  const autoText = $derived(
    annualOff
      ? T.autoOff
      : auto === null
        ? ''
        : auto === 0
          ? T.autoNone
          : fillLine(T.auto, { days: auto }),
  );
  const open = $derived(d.leaveGrantDays !== null);
  /** Stepper 와 묶는 값(넣지 않았을 때는 쓰이지 않는다) */
  let days = $state(0);
  $effect(() => {
    if (d.leaveGrantDays !== null) days = d.leaveGrantDays;
  });
  const both = $derived(
    d.leaveGrantDays === null
      ? ''
      : auto !== null && !annualOff
        ? fillLine(T.both, { grant: d.leaveGrantDays, auto })
        : fillLine(T.only, { grant: d.leaveGrantDays }),
  );
  let openBtn = $state<HTMLButtonElement>();

  async function start() {
    d.leaveGrantDays = annualOff ? 0 : (auto ?? 0);
    await tick();
    document.getElementById(`${prefix}-leave-grant`)?.focus();
  }
  async function clear() {
    d.leaveGrantDays = null;
    await tick();
    openBtn?.focus();
  }
</script>

<div
  class="field leave-grant"
  id="{prefix}-leave-grant-box"
  role="group"
  aria-labelledby="{prefix}-leave-grant-title"
>
  <span class="title" id="{prefix}-leave-grant-title">{T.title}</span>
  {#if autoText}<p class="cap" id="{prefix}-leave-grant-auto">{autoText}</p>{/if}
  {#if !open}
    <p class="cap muted" id="{prefix}-leave-grant-lead">{T.lead}</p>
    <div class="btn-row">
      <button
        type="button"
        class="btn small"
        bind:this={openBtn}
        aria-describedby="{prefix}-leave-grant-lead"
        onclick={start}
      >
        <Icon name="icon-pencil" />
        {T.open}
      </button>
    </div>
  {:else}
    <Stepper
      id="{prefix}-leave-grant"
      label={T.label}
      bind:value={days}
      min={0}
      max={60}
      unit="일"
      onchange={(v) => (d.leaveGrantDays = v)}
      describedby="{prefix}-leave-grant-both {prefix}-leave-grant-year"
    />
    <p class="cap" id="{prefix}-leave-grant-both"><strong>{both}</strong></p>
    <p class="cap muted" id="{prefix}-leave-grant-year">
      {fillLine(T.year, { year: yearOf(d.today) })}
    </p>
    <div class="btn-row">
      <button type="button" class="btn small" onclick={clear}>
        <Icon name="icon-undo" />
        {annualOff ? T.clearOff : T.clear}
      </button>
    </div>
  {/if}
  {#if isAvailable(d.career.leave.compensation) || isAvailable(d.career.leave.saving)}
    <details class="stack">
      <summary>올해 연가 보상·저축 배정 (선택)</summary>
      <p class="cap muted">
        {yearOf(d.today)}년의 기관 확인 값만 입력해요. 사용한 연가나 이미 쌓인 저축연가 잔액과는
        달라요. 모르는 값은 비워 두고 나중에 연가 화면에서 수정해요.
      </p>
      {#if isAvailable(d.career.leave.compensation)}
        <label class="stack">
          확인된 올해 보상 배정 일수
          <input
            class="input"
            type="number"
            min="0"
            max="60"
            step="1"
            bind:value={d.initialCompDays}
          />
        </label>
      {/if}
      {#if isAvailable(d.career.leave.saving)}
        <label class="stack">
          확인된 올해 연말 저축 배정 (분)
          <input
            class="input"
            type="number"
            min="0"
            max="96000"
            step="1"
            bind:value={d.initialCarryMinutes}
          />
        </label>
        <p class="cap muted">
          0이면 저축 원장 항목을 만들지 않아요. 실제 사용 날짜를 만들지는 않아요.
        </p>
      {/if}
      <button
        type="button"
        class="btn small"
        onclick={() => {
          d.initialCompDays = undefined;
          d.initialCarryMinutes = undefined;
        }}
      >
        배정값 입력 취소
      </button>
    </details>
  {/if}
</div>

<style>
  .leave-grant {
    display: grid;
    gap: 6px;
    min-width: 0;
  }
  .title {
    font-weight: 700;
  }
</style>
