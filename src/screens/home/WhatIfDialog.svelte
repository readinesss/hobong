<script lang="ts">
  /**
   * '만약에' 비교(#42). '생애 봉급' 창에서 연다.
   *
   * - 다음 승진 달(한 계급 위)과 퇴직 달(임시)을 바꿔 보면 지금 경로와 무엇이 달라지는지 숫자로만 보인다.
   * - 계산은 lib/calc/whatif.ts(기존 계산의 조합), 문구는 lib/app/whatif-copy.ts.
   * - 고른 달은 이 대화상자의 상태로만 있다. 저장소·카드·결산·공유 어디에도 쓰지 않는다(whatif-scope 테스트).
   * - 금액은 Money 가 가린다. 금액 가리기 중에는 비율이 드러나는 막대도 그리지 않는다. 저장된 퇴직 예정 달이 있는데
   *   가리기가 켜지면(생애 봉급 창이 한 줄로 줄어드는 경우) 이 대화상자는 닫힌다 — 지금 경로의 끝나는 날이 그 달이다.
   * - 승진 규정이 꺼진 직종(준비 중·해당 없음)은 승진 칸을 그리지 않고 사유를 보인다. 퇴직 달은 바꿔 볼 수 있다.
   */
  import { untrack } from 'svelte';
  import { checkRetirePlan } from '../../lib/app/lifetime-copy.ts';
  import { formatWonShort } from '../../lib/app/format.ts';
  import { calendar, view } from '../../lib/app/view.svelte.ts';
  import {
    ALT_LABEL,
    BARS_MASKED,
    BASE_LABEL,
    MONTHLY_LABEL,
    NO_DIFF,
    PAYDAYS_DIFF_LABEL,
    PROMOTE_LABEL,
    RETIRE_LABEL,
    TOTAL_DIFF_LABEL,
    WHATIF_CLOSE,
    WHATIF_HOW_SUMMARY,
    WHATIF_INTRO,
    WHATIF_RESET,
    WHATIF_TITLE,
    beyondPromotedRankLimit,
    checkPromoteMonth,
    countDiff,
    minServiceHint,
    pathLine,
    promoteClosedNote,
    promoteHint,
    promotedRetirementNote,
    retireHint,
    signOf,
    spokenWhatIf,
    stepChange,
    whatIfAssumptions,
    whatIfNotice,
  } from '../../lib/app/whatif-copy.ts';
  import { monthEndOf } from '../../lib/calc/lifetime.ts';
  import { compareWhatIf, promoteGate, promoteMaxMonth } from '../../lib/calc/whatif.ts';
  import { rulesFor, isAvailable } from '../../lib/rules/index.ts';
  import Modal from '../../lib/ui/Modal.svelte';
  import Money from '../../lib/ui/Money.svelte';
  import MonthInput from '../../lib/ui/MonthInput.svelte';
  import OffNote from '../../lib/ui/OffNote.svelte';

  interface Props {
    onclose: () => void;
  }
  let { onclose }: Props = $props();

  const hidden = $derived(view.data.settings.hideAmounts);
  // 저장된 퇴직 예정 달이 가려지는 상태가 되면 닫는다(지금 경로의 끝나는 날이 곧 그 달이다)
  $effect(() => {
    if (view.lifeMasked) untrack(() => onclose());
  });

  const identity = $derived(view.showIdentityHome);
  const noun = $derived(view.rankLabel ? (view.careerRules.ladder?.noun ?? '') : '');
  const baseEnd = $derived(view.lifeEnd.date);
  const year = $derived(Number(view.today.slice(0, 4)));
  const gate = $derived(promoteGate(rulesFor, view.profile, view.today, year));
  const toRankLabel = $derived(gate.open && identity ? gate.toRank.label : null);

  let promote = $state('');
  let retire = $state('');

  const rankLimitRule = $derived(
    isAvailable(view.careerRules.retirement)
      ? (view.careerRules.retirement.rankLimit ?? null)
      : null,
  );
  const retireError = $derived(
    retire === ''
      ? null
      : checkRetirePlan(retire, {
          minMonth: view.lifeEnd.minMonth,
          ageRetireDate: view.lifeAgeRetireDate,
          hasRankLimit: rankLimitRule !== null,
          hireDate: view.profile.hireDate,
        }),
  );
  const retireUsed = $derived(retire !== '' && retireError === null ? retire : null);
  const maxMonth = $derived(baseEnd ? promoteMaxMonth(baseEnd, retireUsed) : null);
  const promoteError = $derived(
    gate.open && maxMonth
      ? checkPromoteMonth(promote, { minMonth: gate.minMonth, maxMonth })
      : null,
  );
  const promoteUsed = $derived(
    gate.open && promote !== '' && promoteError === null ? promote : null,
  );

  const result = $derived.by(() => {
    if (!baseEnd) return null;
    const r = compareWhatIf({
      rules: rulesFor,
      cal: calendar,
      profile: view.profile,
      payday: view.data.settings.payday,
      today: view.today,
      baseEnd,
      baseBasis: view.lifeEnd.basis === 'plan' ? 'plan' : 'retirement',
      promoteMonth: promoteUsed,
      retireMonth: retireUsed,
    });
    return r && !('issue' in r) ? r : null;
  });
  /** 승진 시 호봉의 근거: 직종 해석 결과의 근거에서 읽는다(지방 일반직은 지방공무원 보수규정) */
  const promotionCite = $derived.by(() => {
    const rule = view.careerRules.promotionStep;
    if (!isAvailable(rule)) return null;
    return `${view.rules.laws[rule.source.law]?.name ?? rule.source.law} ${rule.source.article}`;
  });
  const promotionNote = $derived.by(() => {
    const rule = view.careerRules.promotionStep;
    return isAvailable(rule) ? (rule.source.note ?? null) : null;
  });
  const tableYear = $derived(view.lifetime?.tableYear ?? year);

  /** 막대 길이: 두 합계 가운데 큰 쪽을 꽉 채운다(20칸 단위로 끊는다) */
  const CELLS = 20;
  const bars = $derived.by(() => {
    if (!result) return null;
    const top = Math.max(result.base.total, result.alt.total, 1);
    const cells = (v: number) => Math.max(1, Math.round((v / top) * CELLS));
    return { base: cells(result.base.total), alt: cells(result.alt.total) };
  });

  const totalDiffText = $derived(
    result ? `약 ${signOf(result.totalDiff)}${formatWonShort(Math.abs(result.totalDiff))}` : '',
  );
  /** 낭독: 숫자가 바뀐 뒤 한 줄. 처음 열었을 때는 말하지 않는다(두 칸이 비어 있으면 지금 경로와 같다) */
  const spoken = $derived(
    result && (promoteUsed !== null || retireUsed !== null)
      ? spokenWhatIf({
          masked: hidden,
          totalDiff: result.totalDiff,
          totalDiffText,
          paydaysDiff: result.paydaysDiff,
        })
      : '',
  );

  function reset() {
    promote = '';
    retire = '';
  }
</script>

<Modal title={WHATIF_TITLE} icon="icon-coin" {onclose} wide>
  <div class="stack" id="whatif">
    <p class="cap muted">{WHATIF_INTRO}</p>

    <div class="stack fields">
      {#if gate.open && maxMonth}
        <MonthInput
          id="whatif-promote"
          label={PROMOTE_LABEL}
          bind:value={promote}
          hint={promoteHint({ toRankLabel, noun, minMonth: gate.minMonth, maxMonth })}
          error={promoteError ?? undefined}
          describedby={gate.minServiceDate && gate.minServiceDate > view.today
            ? 'whatif-min-service'
            : undefined}
        />
        {#if gate.minServiceDate && gate.minServiceDate > view.today && gate.minServiceMonths}
          <p class="cap muted" id="whatif-min-service">
            {minServiceHint(gate.minServiceMonths, gate.minServiceDate, noun)}
          </p>
        {/if}
      {:else if !gate.open}
        <div class="stack" id="whatif-promote-closed">
          <p class="cap muted">
            {promoteClosedNote(
              gate.kind,
              noun,
              gate.kind === 'rules' && gate.offs.every((o) => o.off.status === 'none'),
            )}
          </p>
          {#if gate.kind === 'rules'}
            {#each gate.offs as item (item.label)}
              <OffNote label={item.label} off={identity ? item.off : { ...item.off, reason: '' }} />
            {/each}
          {:else if gate.kind === 'toPay'}
            <OffNote label="봉급" off={identity ? gate.off : { ...gate.off, reason: '' }} />
          {/if}
        </div>
      {/if}

      {#if baseEnd}
        <MonthInput
          id="whatif-retire"
          label={RETIRE_LABEL}
          bind:value={retire}
          hint={retireHint(baseEnd)}
          error={retireError ?? undefined}
        />
      {/if}
    </div>

    <div class="sr-only" aria-live="polite" id="whatif-live">{spoken}</div>

    {#if result}
      <section class="stack result" aria-labelledby="whatif-result-title" id="whatif-result">
        <h3 class="cap" id="whatif-result-title">견줘 보기</h3>
        <dl class="stack paths">
          <div class="path">
            <dt>{BASE_LABEL}</dt>
            <dd>
              <span class="cap muted" id="whatif-base-line">
                {pathLine({ end: result.base.end, promotion: null, noun })}
              </span>
              <strong id="whatif-base-total">
                <Money value={result.base.total} short approx />
              </strong>
              {#if bars && !hidden}
                <span class="bar base" aria-hidden="true" style="--fill:{bars.base}"><i></i></span>
              {/if}
            </dd>
          </div>
          <div class="path">
            <dt>{ALT_LABEL}</dt>
            <dd>
              <span class="cap muted" id="whatif-alt-line">
                {pathLine({
                  end: result.alt.end,
                  promotion: promoteUsed ? { month: promoteUsed, toRankLabel } : null,
                  noun,
                })}
              </span>
              <strong id="whatif-alt-total"><Money value={result.alt.total} short approx /></strong>
              {#if bars && !hidden}
                <span class="bar alt" aria-hidden="true" style="--fill:{bars.alt}"><i></i></span>
              {/if}
            </dd>
          </div>
        </dl>
        {#if hidden}<p class="cap muted" id="whatif-bars-masked">{BARS_MASKED}</p>{/if}

        <dl class="stack diffs">
          {#if result.promotion && result.monthlyDiff !== null && result.promotion.toStep !== null}
            <div class="kv">
              <dt>{MONTHLY_LABEL}</dt>
              <dd id="whatif-monthly">
                <Money value={Math.abs(result.monthlyDiff)} sign={signOf(result.monthlyDiff)} />
                <span class="cap muted" id="whatif-step-change">
                  ({stepChange(
                    {
                      rank: identity ? result.promotion.fromRank.label : null,
                      step: result.promotion.fromStep,
                    },
                    {
                      rank: identity ? result.promotion.toRank.label : null,
                      step: result.promotion.toStep,
                    },
                  )})
                </span>
              </dd>
            </div>
          {/if}
          <div class="kv">
            <dt>{TOTAL_DIFF_LABEL}</dt>
            <dd id="whatif-total-diff">
              {#if result.totalDiff === 0}{NO_DIFF}{:else}
                <Money
                  value={Math.abs(result.totalDiff)}
                  sign={signOf(result.totalDiff)}
                  short
                  approx
                />
              {/if}
            </dd>
          </div>
          <div class="kv">
            <dt>{PAYDAYS_DIFF_LABEL}</dt>
            <dd id="whatif-paydays-diff" class="num">
              {countDiff(result.paydaysDiff)}
              <span class="cap muted">
                ({result.base.paydaysLeft}번 → {result.alt.paydaysLeft}번)
              </span>
            </dd>
          </div>
        </dl>
        <p class="cap muted">차이는 '만약에 경로 − 지금 경로'예요.</p>

        {#if result.endByPromotedRetirement}
          <p class="note" id="whatif-promoted-retire">
            {promotedRetirementNote({
              baseEnd: result.base.end,
              altEnd: result.alt.end,
              toRankLabel,
              noun,
            })}
          </p>
        {/if}
        {#if retireUsed && result.promotion && result.promotedRankLimitDate && monthEndOf(retireUsed) > result.promotedRankLimitDate}
          <p class="note warn" id="whatif-beyond">
            {beyondPromotedRankLimit(result.promotedRankLimitDate)}
          </p>
        {/if}

        <p class="note" id="whatif-notice">{whatIfNotice(tableYear)}</p>
        <details class="cap fold" id="whatif-how">
          <summary>{WHATIF_HOW_SUMMARY}</summary>
          <ul class="muted how">
            {#each whatIfAssumptions( { promotedFromMaxStep: result.promotedFromMaxStep && result.promotion !== null, promotionCite: result.promotion ? promotionCite : null, promotionNote: result.promotion ? promotionNote : null } ) as line (line)}
              <li>{line}</li>
            {/each}
          </ul>
        </details>
      </section>
    {/if}
  </div>

  {#snippet actions()}
    <button type="button" class="btn" id="whatif-reset" onclick={reset}>{WHATIF_RESET}</button>
    <button type="button" class="btn primary" id="whatif-close" onclick={onclose}>
      {WHATIF_CLOSE}
    </button>
  {/snippet}
</Modal>

<style>
  dl,
  dt,
  dd,
  p,
  h3,
  ul {
    margin: 0;
  }
  .fields {
    padding: 9px;
    background: var(--panel-2);
    gap: 9px;
  }
  .result h3 {
    color: var(--ink);
  }
  .path {
    display: grid;
    gap: 3px;
  }
  .path dd {
    display: grid;
    gap: 3px;
  }
  /* 픽셀 막대: 큰 쪽 합계를 20칸으로 꽉 채우고 칸 단위로 끊는다. 장식이라 낭독하지 않는다 */
  .bar {
    position: relative;
    display: block;
    height: 14px;
    margin: var(--u);
    background: var(--panel-2);
    box-shadow: var(--frame);
    overflow: hidden;
  }
  .bar > i {
    display: block;
    height: 100%;
    width: calc(var(--fill) * 5%);
    background: var(--ink-2);
  }
  .bar.alt > i {
    background: var(--accent);
  }
  .bar::after {
    content: '';
    position: absolute;
    inset: 0;
    background-image: linear-gradient(
      90deg,
      transparent calc(100% - 3px),
      var(--panel) calc(100% - 3px)
    );
    background-size: 5% 100%;
    opacity: 0.55;
  }
  .kv > dd {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    align-items: baseline;
    gap: 0 6px;
  }
  .fold summary {
    cursor: pointer;
    min-height: 44px;
    display: flex;
    align-items: center;
    gap: 6px;
    list-style: none;
  }
  .fold summary::-webkit-details-marker {
    display: none;
  }
  .fold summary::before {
    content: '▶';
    content: '▶' / '';
  }
  .fold[open] summary::before {
    content: '▼';
    content: '▼' / '';
  }
  .how {
    display: grid;
    gap: 6px;
    padding: 0 0 3px 18px;
    overflow-wrap: anywhere;
  }
</style>
