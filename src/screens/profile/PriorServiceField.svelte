<script lang="ts">
  /**
   * 내 정보의 '임용 전 군 복무 (선택)'(#34, 저장 형식 v7 profile.priorService).
   * 형태(닫힌 다섯 개)와 기간(년·개월, 접힌 일)을 받는다. 입대·전역 날짜는 받지 않는다(나이·성별을 덜 드러낸다).
   * '이 기간을 어디에 쓰나요?'의 ✓·✗·준비 중은 규정 데이터(kinds·excludedKinds)로 만든다(직종 이름을 보지 않는다).
   */
  import type { ProfileDraft } from '../../lib/app/draft.svelte.ts';
  import { PRIOR_KIND_LABEL, priorUsage, type UsageStatus } from '../../lib/app/military-copy.ts';
  import { PRIOR_SERVICE_KINDS, type PriorServiceKind } from '../../lib/store/schema.ts';
  import { TALK } from '../../lib/talk.ts';
  import ChipRadio from '../../lib/ui/ChipRadio.svelte';
  import Stepper from '../../lib/ui/Stepper.svelte';

  interface Props {
    d: ProfileDraft;
    error?: string;
    prefix?: string;
  }
  let { d, error, prefix = 'pf' }: Props = $props();

  const H = TALK.questions.step.helper;
  type Choice = PriorServiceKind | 'none';
  const options: { value: Choice; label: string }[] = [
    { value: 'none', label: '없음·말하지 않음' },
    ...PRIOR_SERVICE_KINDS.map((k) => ({ value: k as Choice, label: PRIOR_KIND_LABEL[k] })),
  ];
  let showDays = $state(false);
  const usage = $derived(d.priorKind ? priorUsage(d.rules, d.career, d.priorKind) : []);
  const MARK: Record<UsageStatus, string> = {
    applies: '✓ 넣어요',
    excluded: '✗ 들어가지 않아요',
    pending: '준비 중',
    none: '넣지 않아요',
  };
  /** 40년(480개월)을 넘지 않게: 40년이면 개월은 0 */
  const monthsMax = $derived(d.priorYears >= 40 ? 0 : 11);
  $effect(() => {
    if (d.priorMonths > monthsMax) d.priorMonths = monthsMax;
  });
</script>

<fieldset class="field" id={`${prefix}-prior`} aria-describedby={`${prefix}-prior-hint`}>
  <legend id={`${prefix}-prior-legend`}>
    임용 전 군 복무 <span class="cap muted">선택</span>
  </legend>
  <ChipRadio
    labelledby={`${prefix}-prior-legend`}
    {options}
    value={d.priorKind ?? 'none'}
    onchange={(v) => (d.priorKind = v === 'none' ? null : v)}
  />
  {#if d.priorKind}
    {#if d.priorKind === 'cadre'}
      <p class="cap" id={`${prefix}-prior-cadre`}>{H.cadreNote}</p>
    {/if}
    <div class="dur" role="group" aria-labelledby={`${prefix}-prior-dur`}>
      <span class="label" id={`${prefix}-prior-dur`}>{H.durationLabel}</span>
      <div class="steps">
        <Stepper
          id={`${prefix}-prior-years`}
          label="년"
          bind:value={d.priorYears}
          min={0}
          max={40}
          {error}
        />
        <Stepper
          id={`${prefix}-prior-months`}
          label="개월"
          bind:value={d.priorMonths}
          min={0}
          max={monthsMax}
        />
        {#if showDays || d.priorDays > 0}
          <Stepper
            id={`${prefix}-prior-days`}
            label="일"
            bind:value={d.priorDays}
            min={0}
            max={29}
          />
        {/if}
      </div>
      {#if !showDays && d.priorDays === 0}
        <button type="button" class="btn small ghost days" onclick={() => (showDays = true)}>
          <span aria-hidden="true">▸</span>
          {H.addDays}
        </button>
      {/if}
    </div>
  {/if}
  <span class="hint cap stack" id={`${prefix}-prior-hint`}>
    {#if d.priorKind}
      <span>병적증명서의 복무 기간을 넣어 주세요. {H.onLeave}</span>
      {#if d.priorDays > 0}
        <span>일 단위는 보수 업무지침의 방식(30일을 1개월로)으로 세요.</span>
      {/if}
    {:else}
      <span>군 복무가 있었다면 골라 주세요. 호봉 어림과 연가·정근수당 계산에 써요.</span>
    {/if}
    <span>
      이 브라우저에만 저장되고 카드·공유 문구에는 나가지 않아요. 임용정보 패키지를 내려받으면 그
      파일에도 실려요(암호를 걸면 가려져요).
    </span>
  </span>
  {#if d.priorKind}
    <details class="cap" id={`${prefix}-prior-usage`}>
      <summary>이 기간을 어디에 쓰나요?</summary>
      <ul class="stack well">
        {#each usage as row (row.key)}
          <li data-usage={row.status}>
            <strong>{row.label}</strong>
            <span class="tag">{MARK[row.status]}</span>
            <span class="muted">{row.text}</span>
          </li>
        {/each}
        <li class="muted">쓰지 않는 것: 정년, 시보, 명절휴가비</li>
      </ul>
    </details>
  {/if}
</fieldset>

<style>
  .days {
    justify-self: start;
    align-self: flex-start;
    width: fit-content;
  }
  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
    min-width: 0;
  }
  legend {
    padding: 0;
    margin-bottom: 3px;
  }
  .dur {
    display: grid;
    gap: 6px;
    margin-top: 6px;
  }
  .steps {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
  }
  details summary {
    cursor: pointer;
    min-height: 44px;
    display: flex;
    align-items: center;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    gap: 3px 6px;
    align-items: baseline;
    min-width: 0;
  }
  li .muted {
    flex-basis: 100%;
    overflow-wrap: anywhere;
  }
</style>
