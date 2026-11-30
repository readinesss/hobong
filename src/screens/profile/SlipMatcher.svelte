<script lang="ts">
  /**
   * 명세서 본봉으로 내 호봉 맞춰 보기(#56). 내 정보 폼의 호봉 칸 아래 접힌 상자.
   *
   * - 넣은 금액은 저장하지 않는다(이 화면에서만 들고 있다). 셈은 calc/pay-match.ts.
   * - 같은 금액의 칸이 있으면 모두 보이고(칸마다 그 칸을 쓰는 직종·계급을 묶는다), 없으면 가장 가까운 칸과 차이를
   *   '참고'로 보인다.
   * - [N호봉 넣기]는 같은 금액이 현재 직종·봉급표에 딱 한 칸이고 그 칸이 지금 고른 계급일 때만 보인다(호봉 칸만 바꾼다 —
   *   계급·직종은 바꾸지 않는다: 부록 Z1).
   * - 바깥은 폼이라 금액 칸의 Enter 가 폼 제출로 가지 않고 [맞춰 보기]를 누른다.
   */
  import type { ProfileDraft } from '../../lib/app/draft.svelte.ts';
  import { formatWon, josa } from '../../lib/app/format.ts';
  import {
    applicableStep,
    matchBasePay,
    normalizeSel,
    otherRankInTrack,
    parseWon,
    type PayCell,
    type PayMatch,
  } from '../../lib/calc/pay-match.ts';
  import Money from '../../lib/ui/Money.svelte';

  interface Props {
    d: ProfileDraft;
    idPrefix: string;
    /** 호봉 칸을 채운 뒤(낭독 문장을 넘긴다) */
    onfilled: (message: string) => void;
  }
  let { d, idPrefix, onfilled }: Props = $props();
  const id = (name: string) => `${idPrefix}-slip-${name}`;

  let text = $state('');
  /** [맞춰 보기]를 누른 때의 결과(글자를 고치면 다시 누를 때까지 그대로 — 낭독이 글자마다 바뀌지 않게) */
  let match = $state<PayMatch | null>(null);
  let problem = $state('');

  const current = $derived(
    normalizeSel(d.rules, { track: d.track, payTable: d.payTable, rank: d.draftRank }),
  );
  const step = $derived(match ? applicableStep(match, current, d.step) : null);
  const otherRanks = $derived(match ? otherRankInTrack(match, current) : []);
  /** 같은 금액이 있는데 현재 직종·봉급표에는 없다 */
  const notMine = $derived(
    match?.status === 'exact' &&
      !match.cells.some((c) =>
        c.owners.some((o) => o.track === current.track && o.payTable === current.payTable),
      ),
  );
  const trackName = $derived(d.trackRules.label);
  const yearNote = (c: PayCell) =>
    c.confirmed
      ? `${c.annex} · ${c.tableYear}년 봉급표`
      : `${c.annex} · ${c.tableYear}년 봉급표(${d.rules.year}년 표가 아직 없어 이어 써요)`;
  const cellName = (c: PayCell, i = 0) => `${c.owners[i]?.label ?? c.annex} ${c.step}호봉`;

  /** 낭독 한 줄(누를 때만 바뀐다) */
  const live = $derived.by(() => {
    if (problem) return problem;
    if (!match) return '';
    if (match.status === 'none') return '비교할 봉급표가 없어요.';
    const first = match.cells[0];
    if (!first) return '';
    if (match.status === 'exact') {
      const more = match.cells.length > 1 ? ` 같은 금액이 ${match.cells.length}곳 있어요.` : '';
      return `${cellName(first)}과 같아요.${more}`;
    }
    return `같은 금액은 없어요. 가장 가까운 칸은 ${cellName(first)}이에요(참고).`;
  });

  function find() {
    const parsed = parseWon(text);
    if (parsed.status !== 'ok') {
      match = null;
      problem =
        parsed.status === 'empty'
          ? '명세서의 본봉 금액을 넣어 주세요.'
          : '금액은 2,345,600 이나 234만 5600원처럼 넣어 주세요.';
      return;
    }
    problem = '';
    match = matchBasePay(d.rules, parsed.amount, current);
  }

  function onkeydown(event: KeyboardEvent) {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    find();
  }

  function apply() {
    if (step === null) return;
    d.step = step;
    onfilled(`호봉 칸에 ${step}호봉을 넣었어요. 저장하려면 아래 단추를 눌러 주세요.`);
  }
</script>

<div class="slip stack" id={id('box')}>
  <p class="cap muted">
    급여 명세서의 '본봉(봉급)' 금액을 넣으면 {d.rules.year}년 봉급표에서 같은 금액의 칸을 찾아
    드려요. 넣은 금액은 저장하지 않아요.
  </p>
  <div class="field">
    <label for={id('amount')}>명세서 본봉</label>
    <div class="row">
      <input
        id={id('amount')}
        class="input"
        type="text"
        inputmode="numeric"
        autocomplete="off"
        spellcheck="false"
        placeholder="예: 2,345,600"
        maxlength="20"
        bind:value={text}
        {onkeydown}
        aria-invalid={problem ? 'true' : undefined}
        aria-describedby={problem ? `${id('hint')} ${id('problem')}` : id('hint')}
      />
      <button type="button" class="btn" id={id('find')} onclick={find}>맞춰 보기</button>
    </div>
    <span class="hint cap" id={id('hint')}>
      숫자만, 쉼표·'원'을 붙여도, '234만 5600원'처럼 넣어도 돼요.
    </span>
    {#if problem}<span class="error cap" id={id('problem')}>{problem}</span>{/if}
  </div>

  <p class="sr-only" role="status" aria-live="polite">{live}</p>

  {#if match && match.status === 'exact'}
    <div class="well stack" id={id('result')}>
      <p>
        <strong>{cellName(match.cells[0] as PayCell)}</strong>과 같아요.
        {#if match.cells.length > 1}<span class="muted">
            같은 금액이 {match.cells.length}곳 있어요.
          </span>{/if}
      </p>
      <ul class="cells">
        {#each match.cells as c (`${c.tableId}|${c.column}|${c.step}`)}
          <li>
            <span>{cellName(c)}</span>
            {#if c.owners.length > 1}
              <span class="cap muted">
                같은 칸: {c.owners
                  .slice(1)
                  .map((o) => `${o.label} ${c.step}호봉`)
                  .join(', ')}
              </span>
            {/if}
            <span class="cap muted">{yearNote(c)}</span>
          </li>
        {/each}
      </ul>
      {#if step !== null}
        <div class="btn-row">
          <button type="button" class="btn primary" id={id('apply')} onclick={apply}>
            {step}호봉 넣기
          </button>
        </div>
      {:else if otherRanks.length > 0}
        <p class="note" id={id('other-rank')}>
          {trackName}에서는 {otherRanks.map((o) => o.label).join(', ')} 칸이에요. 지금 고른 {josa(
            d.noun,
            '과',
            '와',
          )} 달라요. {josa(d.noun, '이', '가')} 맞는지 확인해 주세요(이 도우미는 {josa(
            d.noun,
            '을',
            '를',
          )} 바꾸지 않아요).
        </p>
      {:else if notMine}
        <p class="note" id={id('not-mine')}>
          지금 고른 직종({trackName})의 봉급표에는 같은 금액이 없어요. 직종·봉급표를 확인해 주세요.
        </p>
      {/if}
    </div>
  {:else if match && match.status === 'near'}
    <div class="well stack" id={id('result')}>
      <p><strong>같은 금액의 칸은 없어요.</strong> 가장 가까운 칸이에요(참고).</p>
      <ul class="cells">
        {#each match.cells as c (`${c.tableId}|${c.column}|${c.step}`)}
          <li>
            <span>{cellName(c)} · <Money value={c.amount} /></span>
            <span class="cap">
              넣은 금액이 <Money value={Math.abs(c.diff)} />
              {c.diff > 0 ? '더 많아요' : '더 적어요'}
            </span>
            {#if c.owners.length > 1}
              <span class="cap muted">
                같은 칸: {c.owners
                  .slice(1)
                  .map((o) => `${o.label} ${c.step}호봉`)
                  .join(', ')}
              </span>
            {/if}
            <span class="cap muted">{yearNote(c)}</span>
          </li>
        {/each}
      </ul>
      <p class="cap muted">
        {formatWon(match.amount)}은 표에 없는 금액이라 호봉을 정하지 않았어요. 가까운 칸은 참고로만
        봐 주세요.
      </p>
    </div>
  {:else if match && match.status === 'none'}
    <p class="note">비교할 봉급표가 없어요.</p>
  {/if}
  <p class="cap muted">
    그 달에 임용·승급·휴직이 있었거나 근속가봉 등이 붙으면 명세서 본봉이 표와 다를 수 있어요. 공식
    호봉은 인사기록이 기준이에요.
  </p>
</div>

<style>
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px 9px;
    align-items: stretch;
  }
  .row .input {
    flex: 1 1 160px;
    min-width: 0;
  }
  .cells {
    display: grid;
    gap: 6px;
    margin: 0;
    padding-left: 18px;
  }
  .cells li {
    display: grid;
    gap: 2px;
    overflow-wrap: anywhere;
  }
</style>
