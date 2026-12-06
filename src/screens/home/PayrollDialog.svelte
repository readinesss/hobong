<script lang="ts">
  import Money from '../../lib/ui/Money.svelte';
  import { onMount } from 'svelte';
  import { cite } from '../../lib/app/cite.ts';
  import { rulesFor } from '../../lib/rules/index.ts';
  import { clock } from '../../lib/app/clock.svelte.ts';
  import { life } from '../../lib/app/life.svelte.ts';
  import { downloadText } from '../../lib/app/files.ts';
  import {
    appendStatement,
    compareActual,
    emptyStatement,
    latestStatements,
    monthlyActual,
    monthlyActualItems,
    parsePayTsv,
    readStatement,
    PAY_ITEMS,
    PAY_KINDS,
    PAY_LABELS,
    seniorAllowanceCap,
    SENIOR_ALLOWANCE_SOURCE,
    statementKey,
    summarizeStatement,
    type PaySide,
    type PayStatement,
  } from '../../lib/store/payroll.ts';
  import Modal from '../../lib/ui/Modal.svelte';
  import PayrollReference from './PayrollReference.svelte';

  let { onclose }: { onclose: () => void } = $props();
  let draft = $state<PayStatement>(emptyStatement(''));
  let message = $state('');
  let visible = $state(false);
  let paste = $state('');
  let editingBase = '';
  let fileAttempt = 0;
  let currentPay = $state<number | undefined>();
  let promotedPay = $state<number | undefined>();
  let selected = $state<PayStatement | null>(null);
  let compareFrom = $state('');
  let monthlyMonth = $state('');
  let confirmedSeparate = $state(false);
  let compareTo = $state('');
  const records = $derived(life.value.payroll);
  const actuals = $derived(latestStatements(records).filter((item) => item.kind === 'actual'));
  const monthSummary = $derived(monthlyActual(records, monthlyMonth, confirmedSeparate));
  const monthItems = $derived(monthlyActualItems(records, monthlyMonth, confirmedSeparate));
  const actualMonths = $derived([...new Set(actuals.map((item) => item.month))].sort().reverse());
  $effect(() => {
    void records;
    void monthlyMonth;
    confirmedSeparate = false;
  });
  const comparison = $derived.by(() => {
    const a = actuals.find((item) => statementKey(item) === compareFrom);
    const b = actuals.find((item) => statementKey(item) === compareTo);
    return a && b ? compareActual(a, b) : null;
  });
  const latest = $derived(latestStatements(records));
  const recentActual = $derived(
    [...actuals].sort((a, b) => (b.paidOn || b.month).localeCompare(a.paidOn || a.month))[0] ??
      null,
  );
  const recentSummary = $derived(recentActual ? summarizeStatement(recentActual) : null);
  const summary = $derived(summarizeStatement(draft));
  const cap = $derived(seniorAllowanceCap(currentPay ?? -1, promotedPay ?? -1));
  const fmt = (n: number | null) => (n === null ? '미확인' : n.toLocaleString('ko-KR') + '원');

  onMount(() => {
    life.load();
    draft = emptyStatement(clock.today.slice(0, 7));
    editingBase = JSON.stringify(records);
  });
  function invalidateConfirmation() {
    draft.complete = false;
  }
  function add(side: PaySide) {
    if (draft.rows.length >= 80) return;
    draft.rows = [...draft.rows, { side, name: '', amount: null, basis: '' }];
    draft.complete = false;
  }
  function importRows() {
    const rows = parsePayTsv(paste);
    if (!rows || draft.rows.length + rows.length > 80) {
      message = '열 형식이나 소계 포함 여부를 확인해 주세요. 기존 초안은 유지했어요.';
      return;
    }
    draft.rows = [...draft.rows, ...rows];
    draft.complete = false;
    paste = '';
    message = '초안에 추가했어요. 원본과 금액을 대조해 주세요.';
  }
  async function importFile(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    const before = JSON.stringify(draft);
    const attempt = ++fileAttempt;
    input.value = '';
    if (!file || file.size > 96000 || !/\.(tsv|txt)$/i.test(file.name)) {
      message = '96KB 이하의 탭 구분 텍스트 파일을 선택해 주세요.';
      return;
    }
    try {
      const raw = await file.text();
      if (attempt !== fileAttempt) return;
      if (before !== JSON.stringify(draft)) {
        message = '초안이 바뀌었어요. 파일을 다시 선택해 주세요.';
        return;
      }
      const rows = parsePayTsv(raw.replace(/^\uFEFF/, ''));
      if (!rows || draft.rows.length + rows.length > 80) {
        message = '형식 또는 항목 수를 확인해 주세요. 기존 초안은 유지했어요.';
        return;
      }
      draft.rows = [...draft.rows, ...rows];
      draft.complete = false;
      message = '기기 안에서 읽었어요. 원본과 대조한 뒤 저장해 주세요.';
    } catch {
      if (attempt === fileAttempt) message = '파일을 읽지 못했어요.';
    }
  }
  function open(s: PayStatement) {
    life.load();
    const current = latestStatements(life.value.payroll).find(
      (item) => statementKey(item) === statementKey(s),
    );
    if (!current || JSON.stringify(current) !== JSON.stringify(s)) {
      message = '다른 탭에서 명세가 바뀌었어요. 최신 명세를 다시 선택해 주세요.';
      return;
    }
    fileAttempt += 1;
    editingBase = JSON.stringify(records);
    draft = JSON.parse(JSON.stringify(current));
    selected = current;
    visible = true;
    message = '수정 후 저장하면 이전 명세도 보존해요.';
  }
  function reset() {
    fileAttempt += 1;
    life.load();
    draft = emptyStatement(clock.today.slice(0, 7));
    selected = null;
    editingBase = JSON.stringify(records);
    message = '';
  }
  function save() {
    fileAttempt += 1;
    life.load();
    if (editingBase !== JSON.stringify(records)) {
      message = '다른 탭에서 명세가 바뀌었어요. 초안을 내려받고 다시 열어 주세요.';
      return;
    }
    const normalized = readStatement({
      ...draft,
      declaredGross: draft.declaredGross ?? null,
      declaredDeduction: draft.declaredDeduction ?? null,
      declaredNet: draft.declaredNet ?? null,
      rows: draft.rows.map((row) => ({ ...row, amount: row.amount ?? null })),
    });
    if (!normalized) {
      message = '명세 입력값 또는 저장 한도를 확인해 주세요.';
      return;
    }
    if (selected && statementKey(selected) !== statementKey(normalized)) {
      message =
        '정정 시 지급월·지급일·구분·명세 이름은 유지해 주세요. 새 명세는 새로 쓰기로 시작해요.';
      return;
    }
    if (!selected && latest.some((item) => statementKey(item) === statementKey(normalized))) {
      message = '이미 같은 명세가 있어요. 기존 명세를 열어 정정해 주세요.';
      return;
    }
    if (summarizeStatement(normalized).checks.includes(false)) {
      message = '명세서 합계가 일치하지 않아요. 원본을 확인해 주세요.';
      return;
    }
    const next = appendStatement(records, normalized);
    if (!next || !life.set({ ...life.value, payroll: next })) {
      message = '명세 입력값 또는 저장 한도를 확인해 주세요.';
      return;
    }
    editingBase = JSON.stringify(next);
    selected = normalized;
    message =
      life.status === 'saved'
        ? '명세를 저장했어요.'
        : '이 탭에만 남아 있어요. 다시 저장하거나 초안을 내려받아 주세요.';
  }
</script>

<Modal title="개인별 보수명세" icon="icon-coin" {onclose} wide>
  <div class="stack wide">
    <div class="well stack">
      <h3>최근 실제 급여</h3>
      {#if recentActual && recentSummary}
        <p class="cap">
          {recentActual.month} · {recentActual.label} · {recentActual.complete &&
          !recentSummary.checks.includes(false)
            ? '확인된 항목'
            : '입력 확인 필요'}
        </p>
        <p>
          실수령액 <strong>
            {#if recentActual.complete && !recentSummary.checks.includes(false) && recentSummary.net !== null}<Money
                value={recentSummary.net}
              />{:else}미확인{/if}
          </strong>
        </p>
        <div class="kv">
          <span>총 지급</span>{#if recentSummary.gross !== null}<Money
              value={recentSummary.gross}
            />{:else}미확인{/if}
        </div>
        <div class="kv">
          <span>총 공제</span>{#if recentSummary.deduction !== null}<Money
              value={recentSummary.deduction}
            />{:else}미확인{/if}
        </div>
        <p class="cap muted">
          최근 명세 한 건이에요. 같은 달의 추가 지급분은 월별 합계를 확인해요.
        </p>
      {:else}
        <p>
          아직 실제 명세가 없어요. 급여 명세서에 적힌 지급액과 공제액을 입력하면 실수령액을 확인할
          수 있어요.
        </p>
      {/if}
      <p class="cap muted">실제·예상·가상 기록은 구분하고 기기에만 저장해요.</p>
    </div>
    <button type="button" class="btn" aria-pressed={visible} onclick={() => (visible = !visible)}>
      {visible ? '명세 입력 닫기 · 금액 가리기' : '금액 및 명세 입력 보기'}
    </button>
    {#if visible}
      <p class="note">
        1. 지급월과 명세 이름 선택 → 2. 지급·공제 항목 추가 → 3. 실제 명세와 합계 확인 후 저장
      </p>
      <div class="btn-row wrap">
        <button type="button" class="btn" onclick={reset}>새 명세 쓰기</button>
        {#each latest as s (statementKey(s))}
          <button type="button" class="btn" onclick={() => open(s)}>
            {s.month} · {PAY_LABELS[s.kind]} · {s.label}
          </button>
        {/each}
      </div>
      {#if selected}
        <details>
          <summary>이 명세의 이전 기록</summary>
          {#each records.filter((s) => statementKey(s) === statementKey(selected as PayStatement)) as s, i (i)}
            <p>
              {i + 1}번째 기록 · 지급 {fmt(summarizeStatement(s).gross)} · 공제 {fmt(
                summarizeStatement(s).deduction,
              )}
            </p>
          {/each}
        </details>
      {/if}
      <label class="stack">
        지급월 <input
          class="input"
          type="month"
          bind:value={draft.month}
          oninput={invalidateConfirmation}
        />
      </label>
      <label class="stack">
        지급일 (선택) <input
          class="input"
          type="date"
          bind:value={draft.paidOn}
          oninput={invalidateConfirmation}
        />
      </label>
      <label class="stack">
        명세 이름 <input
          class="input"
          maxlength="60"
          bind:value={draft.label}
          oninput={invalidateConfirmation}
        />
      </label>
      <label class="stack">
        기록 구분
        <select
          class="input"
          aria-label="기록 구분"
          bind:value={draft.kind}
          onchange={invalidateConfirmation}
        >
          {#each PAY_KINDS as kind (kind)}
            <option value={kind}>{PAY_LABELS[kind]}</option>
          {/each}
        </select>
      </label>
      <datalist id="payroll-names">
        {#each [...PAY_ITEMS.pay, ...PAY_ITEMS.deduction] as name (name)}
          <option value={name}></option>
        {/each}
      </datalist>
      {#each draft.rows as row, i (i)}
        <fieldset class="stack">
          <legend>{i + 1}. {row.side === 'pay' ? '지급' : '공제'}</legend>
          <label class="stack">
            항목명 <input
              class="input"
              list="payroll-names"
              maxlength="80"
              bind:value={row.name}
              oninput={invalidateConfirmation}
            />
          </label>
          <label class="stack">
            금액 (원) <input
              class="input"
              type="number"
              step="1"
              min="-1000000000"
              max="1000000000"
              bind:value={row.amount}
              oninput={invalidateConfirmation}
            />
          </label>
          <label class="stack">
            산식·기준 메모 (선택) <input
              class="input"
              maxlength="200"
              bind:value={row.basis}
              oninput={invalidateConfirmation}
            />
          </label>
          <button
            type="button"
            class="btn small"
            onclick={() => {
              draft.rows = draft.rows.filter((_, index) => index !== i);
              draft.complete = false;
            }}
          >
            초안 항목 빼기
          </button>
        </fieldset>
      {/each}
      <div class="btn-row wrap">
        <button type="button" class="btn" onclick={() => add('pay')}>지급 항목 추가</button>
        <button type="button" class="btn" onclick={() => add('deduction')}>공제 항목 추가</button>
      </div>
      <details class="stack">
        <summary>표 복사해서 붙여넣기</summary>
        <p class="cap muted">
          탭으로 구분한 지급/공제, 항목명, 금액, 선택 메모 순서예요. 합계·소계는 빼고 미확인 금액은
          '미확인'으로 적어요. 외부 전송은 없어요.
        </p>
        <textarea class="input" aria-label="명세 표 붙여넣기" rows="4" bind:value={paste}
        ></textarea>
        <button type="button" class="btn" onclick={importRows}>표를 초안에 추가</button>
        <label class="stack">
          명세 텍스트 파일 선택 <input type="file" accept=".tsv,.txt" onchange={importFile} />
        </label>
        <p class="cap muted">
          PDF 원본의 자동 분석은 아직 지원하지 않아요. 표를 복사해 탭 구분 텍스트로 정리해 주세요.
        </p>
      </details>
      <label class="stack">
        명세서 지급 합계 (선택) <input
          class="input"
          type="number"
          bind:value={draft.declaredGross}
          oninput={invalidateConfirmation}
        />
      </label>
      <label class="stack">
        명세서 공제 합계 (선택) <input
          class="input"
          type="number"
          bind:value={draft.declaredDeduction}
          oninput={invalidateConfirmation}
        />
      </label>
      <label class="stack">
        명세서 실수령액 (선택) <input
          class="input"
          type="number"
          bind:value={draft.declaredNet}
          oninput={invalidateConfirmation}
        />
      </label>
      <label class="row">
        <input type="checkbox" bind:checked={draft.complete} /> 모든 지급·공제 항목을 확인했어요.
      </label>
      <p>입력 지급액: {fmt(summary.gross)} · 입력 공제액: {fmt(summary.deduction)}</p>
      <p>실수령액 합산: {fmt(summary.net)}</p>
      {#if summary.checks.includes(false)}
        <p class="note warn">명세서 합계와 다르게 계산돼요.</p>
      {/if}
      <div class="btn-row wrap">
        <button type="button" class="btn primary" onclick={save}>명세 저장</button>
        <button
          type="button"
          class="btn"
          onclick={() => downloadText(JSON.stringify(draft), 'hobong-pay-draft.json')}
        >
          초안 내려받기
        </button>
      </div>
      <details class="stack">
        <summary>월별 실제 명세 합계</summary>
        <label class="stack">
          지급월 선택
          <select class="input" bind:value={monthlyMonth}>
            <option value="">월 선택</option>
            {#each actualMonths as month (month)}
              <option value={month}>{month}</option>
            {/each}
          </select>
        </label>
        {#if monthlyMonth}
          <p>
            최신 실제 명세 {monthSummary.count}건 · 불완전 또는 불일치 {monthSummary.incomplete}건
          </p>
          <label>
            <input type="checkbox" bind:checked={confirmedSeparate} />
            각 명세가 서로 다른 지급분이며 중복 합산이 아님을 확인했어요.
          </label>
          <p>월 지급 합계: {fmt(monthSummary.totals?.gross ?? null)}</p>
          <p>월 공제 합계: {fmt(monthSummary.totals?.deduction ?? null)}</p>
          <p>월 실수령 합계: {fmt(monthSummary.totals?.net ?? null)}</p>
          {#if monthItems}
            <details class="stack">
              <summary>월별 지급·공제 항목별 합계</summary>
              <p class="cap muted">
                명세의 원래 명칭과 지급·공제 구분을 유지하며, 명칭이 같은 항목만 합산해요.
              </p>
              {#each monthItems as item (JSON.stringify([item.side, item.name]))}
                <div class="kv">
                  <span class="cap">
                    {item.side === 'pay' ? '지급' : '공제'} · {item.name} ({item.rows}행)
                  </span>
                  <span>{fmt(item.amount)}</span>
                </div>
              {/each}
            </details>
          {/if}
        {/if}
        <p class="cap muted">
          지급월 기준 최신 실제 명세만 합산해요. 예상·가상·근무 원장은 제외하고 정정 전 명세는
          합산하지 않아요. 누락된 명세가 없는지는 직접 확인해요.
        </p>
      </details>
      <details class="stack">
        <summary>실제 명세 두 달 비교</summary>
        <p class="cap muted">
          선택한 두 명세만 비교해요. 같은 달 여러 명세를 임의로 합산하지 않아요.
        </p>
        <label class="stack">
          비교 기준 명세
          <select class="input" bind:value={compareFrom}>
            <option value="">선택</option>
            {#each actuals as item (statementKey(item))}
              <option value={statementKey(item)}>
                {item.month} · {item.paidOn || '지급일 미정'} · {item.label}
              </option>
            {/each}
          </select>
        </label>
        <label class="stack">
          비교 대상 명세
          <select class="input" bind:value={compareTo}>
            <option value="">선택</option>
            {#each actuals as item (statementKey(item))}
              <option value={statementKey(item)}>
                {item.month} · {item.paidOn || '지급일 미정'} · {item.label}
              </option>
            {/each}
          </select>
        </label>
        {#if comparison}
          <p>지급 변화: {fmt(comparison.gross)}</p>
          <p>공제 변화: {fmt(comparison.deduction)}</p>
          <p>실수령 변화: {fmt(comparison.net)}</p>
        {:else}
          <p class="cap muted">서로 다른 달의 확인된 실제 명세를 골라 주세요.</p>
        {/if}
      </details>
      <PayrollReference />
      <details class="stack">
        <summary>대우공무원수당 상한 참고</summary>
        <p class="cap muted">
          {cite(rulesFor(2026).laws, SENIOR_ALLOWANCE_SOURCE, true)} (2026.10.2. 시행). 실제 선발·예산·감액·가산
          및 승진 시 봉급 확인이 필요해요. 원 단위 처리 전 값이며 자동 지급으로 저장하지 않아요.
        </p>
        <label class="stack">
          현재 월봉급액 <input class="input" type="number" bind:value={currentPay} />
        </label>
        <label class="stack">
          승진 시 월봉급액 <input class="input" type="number" bind:value={promotedPay} />
        </label>
        <p>상한 적용 참고액: {fmt(cap)}</p>
      </details>
    {/if}
    {#if life.status !== 'saved'}
      <p class="note warn">미저장 또는 충돌 상태예요. 닫기 전에 파일로 보관해 주세요.</p>
      <button type="button" class="btn" onclick={() => life.retry()}>다시 저장</button>
      <button
        type="button"
        class="btn"
        onclick={() => downloadText(JSON.stringify(life.value), 'hobong-life.json')}
      >
        생활 기록 내려받기
      </button>
    {/if}
    <p role="status">{message}</p>
  </div>
</Modal>

<style>
  fieldset {
    min-width: 0;
    border: 1px solid var(--ink-2);
    padding: 8px;
  }
  input,
  select,
  textarea {
    min-width: 0;
    width: 100%;
  }
</style>
