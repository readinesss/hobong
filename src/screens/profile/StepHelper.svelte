<script lang="ts">
  /**
   * 호봉 어림 도우미(#34). 임용 전 군 복무로 임용일 호봉·첫 승급일·오늘의 호봉·다음 승급일을 어림해 채운다.
   *
   * - 'talk'(말을 거는 첫 입력): 세 번 묻는다(다녀왔는지 → 어떻게 → 얼마나). 한 화면에 차례로 펼쳐 앞 질문을 언제든
   *   바꿀 수 있다. [이걸로 넣을게요]를 누르면 호봉·다음 승급일과 함께 '임용 전 군 복무'도 초안에 넣는다.
   * - 'form'(한 번에 쓰기·내 정보): 위의 '임용 전 군 복무' 칸을 읽고, 저장하지 않는 '그 밖에 인정받은 경력'만 더 받는다.
   * - 어림 어투("…이었을 거예요")와 '공식 호봉은 인사기록이 기준'을 늘 함께 보인다. 셈은 calc/initial-step.ts.
   * - 결과가 바뀔 때만 한 번 낭독한다(aria-live 는 짧은 요약 한 줄).
   */
  import { untrack } from 'svelte';
  import type { ProfileDraft } from '../../lib/app/draft.svelte.ts';
  import { formatLongDate, formatSpan, josa } from '../../lib/app/format.ts';
  import { PRIOR_KIND_LABEL } from '../../lib/app/military-copy.ts';
  import { isZeroSpan } from '../../lib/calc/career-span.ts';
  import { estimateInitialStep, type InitialStepResult } from '../../lib/calc/initial-step.ts';
  import {
    PRIOR_SERVICE_KINDS,
    type PriorService,
    type PriorServiceKind,
  } from '../../lib/store/schema.ts';
  import { fillLine, TALK } from '../../lib/talk.ts';
  import ChipRadio from '../../lib/ui/ChipRadio.svelte';
  import OffNote from '../../lib/ui/OffNote.svelte';
  import Stepper from '../../lib/ui/Stepper.svelte';

  interface Props {
    d: ProfileDraft;
    mode: 'talk' | 'form';
    idPrefix: string;
    /** 채운 뒤(낭독 문장을 넘긴다) */
    onfilled: (message: string) => void;
    /** [직접 넣을게요](말을 거는 첫 입력) */
    onself?: () => void;
  }
  let { d, mode, idPrefix, onfilled, onself }: Props = $props();

  const H = TALK.questions.step.helper;
  const id = (name: string) => `${idPrefix}-helper-${name}`;

  // ── 말을 거는 방식의 답(화면 안에서만) ──────────────────────────────
  type Went = 'yes' | 'no' | 'skip';
  let went = $state<Went | null>(null);
  let kind = $state<PriorServiceKind | null>(null);
  let years = $state(0);
  let months = $state(0);
  let days = $state(0);
  let showDays = $state(false);
  // 한 번에 쓰기에서 이미 넣은 군 복무가 있으면 그 값으로 시작한다(처음 한 번만 읽는다)
  const start = untrack(() => (mode === 'talk' ? d.priorService : null));
  if (start) {
    went = 'yes';
    kind = start.kind;
    years = Math.floor(start.months / 12);
    months = start.months % 12;
    days = start.days;
    showDays = start.days > 0;
  }
  // ── 두 방식 공통 ─────────────────────────────────────────────────────
  /** 부사관·장교: 병 복무도 있는지('no' 면 부사관·장교로만) */
  let mixed = $state<'no' | 'yes'>('no');
  let sameYears = $state(0);
  let sameMonths = $state(0);

  const prior = $derived.by<PriorService | null>(() => {
    if (mode === 'form') return d.priorService;
    if (went !== 'yes' || kind === null) return null;
    const total = years * 12 + months;
    return total + days > 0 ? { kind, months: total, days } : null;
  });
  const currentKind = $derived(mode === 'form' ? d.priorKind : kind);
  /** 말을 거는 방식에서 아직 답이 모자라 어림하지 않는 상태 */
  const waiting = $derived(
    mode === 'talk' && (went === null || (went === 'yes' && (kind === null || prior === null))),
  );
  const rankDate = $derived((d.askRank && d.promoted ? d.rankDate : '') || d.hireDate);
  const result = $derived<InitialStepResult | null>(
    !d.hireDate || waiting
      ? null
      : estimateInitialStep(
          d.career,
          {
            hireDate: d.hireDate,
            rankDate: rankDate || d.hireDate,
            prior,
            sameRank: mode === 'form' ? { years: sameYears, months: sameMonths, days: 0 } : null,
            mixedWithEnlisted: currentKind === 'cadre' && mixed === 'yes',
          },
          d.today,
        ),
  );
  const ok = $derived(result && result.status === 'ok' ? result : null);
  const maxed = $derived(ok !== null && ok.nextRaise === null);
  const day = (v: string) => formatLongDate(v);
  /** 지난 날이면 '…이었을', 앞날이면 '…일' */
  const wasOrWill = (v: string) => (v <= d.today ? `${day(v)}이었을` : `${day(v)}일`);

  const lines = $derived.by<string[]>(() => {
    if (!ok) return [];
    const out: string[] = [];
    const hire = day(d.hireDate);
    // 군 복무도 다른 인정 경력도 넣지 않았으면 '인정받은 다른 경력이 없다면'으로 시작한다
    const plain = prior === null && (mode === 'talk' || (sameYears === 0 && sameMonths === 0));
    out.push(fillLine(plain ? H.startPlain : H.start, { hire, step: ok.initial }));
    if (ok.capped) out.push(H.capped);
    if (!isZeroSpan(ok.residual))
      out.push(
        fillLine(H.residual, {
          rest: josa(formatSpan(ok.residual), '은', '는'),
          first: wasOrWill(ok.firstRaise),
        }),
      );
    else out.push(fillLine(H.first, { first: wasOrWill(ok.firstRaise) }));
    if (ok.stepToday === null) {
      if (ok.nextRaise) out.push(fillLine(H.promoted, { date: day(ok.nextRaise) }));
    } else if (maxed) out.push(fillLine(H.todayMax, { step: ok.stepToday }));
    else if (ok.nextRaise)
      out.push(fillLine(H.today, { step: ok.stepToday, date: day(ok.nextRaise) }));
    if (ok.irregularSecond) out.push(fillLine(H.irregular, { date: day(ok.irregularSecond) }));
    if (mode === 'talk' && went === 'skip') out.push(H.skipNote);
    return out;
  });
  /** 낭독 한 줄(결과가 바뀔 때만 바뀐다) */
  const live = $derived(
    ok
      ? ok.stepToday !== null
        ? `${ok.stepToday}호봉${ok.nextRaise ? `, 다음 승급 ${day(ok.nextRaise)}` : ''}로 어림돼요.`
        : ok.nextRaise
          ? `다음 승급 ${day(ok.nextRaise)}로 어림돼요.`
          : ''
      : result && result.status !== 'ok'
        ? `호봉 어림: 준비 중. ${result.reason}`
        : '',
  );
  const canFill = $derived(ok !== null && (ok.stepToday !== null || ok.nextRaise !== null));

  function fill() {
    if (!ok) return;
    if (mode === 'talk') d.setPriorService(went === 'yes' ? prior : null);
    let message = '';
    if (ok.stepToday !== null) {
      d.step = ok.stepToday;
      const date = ok.nextRaise ?? ok.reachedMaxOn ?? d.nextStepDate;
      d.nextStepDate = date;
      message = fillLine(H.filled, { step: ok.stepToday, date: date ? day(date) : '' });
    } else if (ok.nextRaise) {
      d.nextStepDate = ok.nextRaise;
      message = fillLine(H.filledDate, { date: day(ok.nextRaise) });
    }
    onfilled(message);
  }

  /**
   * 도우미 안의 칩에서 Enter 는 바깥 질문의 [다음]으로 가지 않고, 그 칩을 고른다(#45 — Space 와 같게).
   * 바깥으로 올리지 않으려고 기본 동작을 막으면 단추의 클릭도 사라지므로 직접 누른다
   */
  function onkeydown(event: KeyboardEvent) {
    const target = event.target;
    if (event.key === 'Enter' && target instanceof HTMLElement && target.closest('.helper')) {
      if (target.getAttribute('role') === 'radio') {
        event.preventDefault();
        event.stopPropagation();
        if (!event.isComposing && target.getAttribute('aria-disabled') !== 'true') target.click();
      }
      // 기간 칸의 Enter 로 바깥 질문이 넘어가지 않게(채우기는 버튼으로 한다)
      if (target instanceof HTMLInputElement) {
        event.preventDefault();
        event.stopPropagation();
      }
    }
  }
  const kindOptions = PRIOR_SERVICE_KINDS.map((k) => ({ value: k, label: PRIOR_KIND_LABEL[k] }));
  const yearsMax = 40;
  const monthsMax = $derived(years >= 40 ? 0 : 11);
  $effect(() => {
    if (months > monthsMax) months = monthsMax;
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="helper stack" id={id('box')} {onkeydown}>
  {#if mode === 'talk'}
    <div class="field">
      <span class="label" id={id('went')}>{H.went}</span>
      <ChipRadio
        labelledby={id('went')}
        options={[
          { value: 'yes', label: H.wentYes },
          { value: 'no', label: H.wentNo },
          { value: 'skip', label: H.wentSkip },
        ]}
        value={went ?? ''}
        onchange={(v) => (went = v as Went)}
      />
    </div>
    {#if went === 'yes'}
      <div class="field">
        <span class="label" id={id('kind')}>{H.kind}</span>
        <ChipRadio
          labelledby={id('kind')}
          options={kindOptions}
          value={kind ?? ''}
          onchange={(v) => (kind = v as PriorServiceKind)}
        />
      </div>
    {/if}
  {/if}

  {#if currentKind === 'cadre'}
    {#if mode === 'talk'}<p class="cap">{H.cadreNote}</p>{/if}
    <div class="field">
      <span class="label" id={id('mixed')}>{H.mixedAsk}</span>
      <ChipRadio
        labelledby={id('mixed')}
        options={[
          { value: 'no', label: H.mixedNo },
          { value: 'yes', label: H.mixedYes },
        ]}
        value={mixed}
        onchange={(v) => (mixed = v)}
      />
    </div>
  {/if}

  {#if mode === 'talk' && went === 'yes' && kind !== null}
    <div class="field" role="group" aria-labelledby={id('dur')}>
      <span class="label" id={id('dur')}>{H.duration}</span>
      <div class="steps">
        <Stepper id={id('years')} label="년" bind:value={years} min={0} max={yearsMax} />
        <Stepper id={id('months')} label="개월" bind:value={months} min={0} max={monthsMax} />
        {#if showDays}
          <Stepper id={id('days')} label="일" bind:value={days} min={0} max={29} />
        {/if}
      </div>
      {#if !showDays}
        <button type="button" class="btn small ghost days" onclick={() => (showDays = true)}>
          <span aria-hidden="true">▸</span>
          {H.addDays}
        </button>
      {/if}
      <span class="hint cap">{H.onLeave}</span>
    </div>
  {/if}

  {#if mode === 'form'}
    {#if !d.priorKind}<p class="cap muted">{H.formNoPrior} {H.onLeave}</p>{/if}
    <div class="field" role="group" aria-labelledby={id('same')}>
      <span class="label cap" id={id('same')}>{H.sameRank}</span>
      <div class="steps">
        <Stepper id={id('same-years')} label="년" bind:value={sameYears} min={0} max={40} />
        <Stepper id={id('same-months')} label="개월" bind:value={sameMonths} min={0} max={11} />
      </div>
    </div>
  {/if}

  <p class="sr-only" role="status" aria-live="polite">{live}</p>
  {#if mode === 'talk' && went === 'yes' && kind !== null && prior === null}
    <p class="cap muted">{H.needDuration}</p>
  {/if}
  {#if result && result.status !== 'ok'}
    <OffNote label="호봉 어림" off={{ status: result.status, reason: result.reason }} />
    {#if mode === 'talk' && went === 'yes'}<p class="cap muted">{H.savePending}</p>{/if}
  {:else if ok}
    <div class="result well stack" id={id('result')}>
      {#each lines as line, i (i)}<p>{line}</p>{/each}
      <dl class="kv-list">
        <div class="kv">
          <dt>{H.dlInitial}</dt>
          <dd>{ok.initial}호봉</dd>
        </div>
        {#if !isZeroSpan(ok.residual)}
          <div class="kv">
            <dt>{H.dlResidual}</dt>
            <dd>{formatSpan(ok.residual)}</dd>
          </div>
        {/if}
        <div class="kv">
          <dt>{H.dlFirst}</dt>
          <dd>{day(ok.firstRaise)}</dd>
        </div>
        {#if ok.stepToday !== null}
          <div class="kv">
            <dt>{H.dlToday}</dt>
            <dd>{ok.stepToday}호봉</dd>
          </div>
        {/if}
        {#if ok.nextRaise}
          <div class="kv">
            <dt>{H.dlNext}</dt>
            <dd>{day(ok.nextRaise)}</dd>
          </div>
        {/if}
      </dl>
      {#if mode === 'talk' && went === 'yes' && prior}<p class="cap">{H.saveNote}</p>{/if}
      <div class="btn-row">
        {#if canFill}
          <button type="button" class="btn primary" id={id('fill')} onclick={fill}>
            {mode === 'talk' ? H.use : ok.stepToday !== null ? H.fill : H.fillDate}
          </button>
        {/if}
        {#if mode === 'talk' && onself}
          <button type="button" class="btn" onclick={onself}>{H.self}</button>
        {/if}
      </div>
      <p class="cap muted">{H.notice} {H.noticeMore}</p>
    </div>
  {/if}
  {#if mode === 'talk' && !ok && onself}
    <div class="btn-row">
      <button type="button" class="btn" onclick={onself}>{H.self}</button>
    </div>
  {/if}
</div>

<style>
  .days {
    justify-self: start;
    align-self: flex-start;
    width: fit-content;
  }
  .steps {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 12px;
  }
  .result p {
    overflow-wrap: anywhere;
  }
  .kv-list {
    display: grid;
    gap: 3px;
  }
</style>
