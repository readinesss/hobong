<script lang="ts">
  import Money from '../../lib/ui/Money.svelte';
  import { workerInsuranceReference } from '../../lib/calc/worker-insurance-reference.ts';

  let confirmed = $state(false);
  let year = $state<number | undefined>(2026);
  let pensionBase = $state<number | undefined>();
  let healthBase = $state<number | undefined>();
  let employmentBase = $state<number | undefined>();
  let gross = $state<number | undefined>();
  let otherDeductions = $state<number | undefined>();
  const result = $derived(
    workerInsuranceReference({
      confirmed,
      year,
      pensionBase,
      healthBase,
      employmentBase,
      gross,
      otherDeductions,
    }),
  );
</script>

<details class="stack">
  <summary>근로자 4대 보험·실수령 참고 계산</summary>
  <p class="cap muted">
    2026년 일반 근로자의 통상적인 월별 본인부담 산식이에요. 노무제공자·특례·보험료 지원·정산은
    별도로 확인해요.
  </p>
  <label>
    <input type="checkbox" bind:checked={confirmed} />
    일반 근로자이며 각 보험의 적용 여부와 산정기준을 확인했어요.
  </label>
  {#if confirmed}
    <label class="stack">
      보험료 적용 연도
      <input class="input" type="number" bind:value={year} />
    </label>
    {#if year !== 2026}
      <p class="note warn">2026년 보험료율만 지원해요.</p>
    {:else}
      <p class="cap muted">
        가입하지 않는 것이 확인된 보험만 0을 입력해요. 모르는 값은 비워 두어요.
      </p>
      <label class="stack">
        국민연금 확정 기준소득월액 (원)
        <input class="input" type="number" min="0" max="1000000000" bind:value={pensionBase} />
      </label>
      <label class="stack">
        건강보험 확정 보수월액 (원)
        <input class="input" type="number" min="0" max="1000000000" bind:value={healthBase} />
      </label>
      <label class="stack">
        고용보험 확정 산정 보수 (원)
        <input class="input" type="number" min="0" max="1000000000" bind:value={employmentBase} />
      </label>
      <p>국민연금 (4.75%): <Money value={result.pension} precision={4} /></p>
      <p>건강보험 (3.595%): <Money value={result.health} precision={4} /></p>
      <p>장기요양 (0.4724%): <Money value={result.care} precision={4} /></p>
      <p>고용보험 실업급여 (0.9%): <Money value={result.employment} precision={4} /></p>
      <p>산재보험 근로자 부담: <Money value={result.accident} precision={4} /> (사업주 부담)</p>
      <p>본인부담 보험료 참고 합계: <Money value={result.total} precision={4} /></p>
      <label class="stack">
        월 세전 총지급액 (원)
        <input class="input" type="number" min="0" max="1000000000" bind:value={gross} />
      </label>
      <label class="stack">
        확인된 세금·보험 외 기타 공제 합계 (원)
        <input class="input" type="number" min="0" max="1000000000" bind:value={otherDeductions} />
      </label>
      <p>실수령 참고액: <Money value={result.net} precision={4} /></p>
      {#if result.net !== null && result.net < 0}
        <p class="note warn">총 공제액이 지급액보다 커요. 입력과 정산 여부를 확인해 주세요.</p>
      {/if}
    {/if}
  {/if}
  <p class="cap muted">
    국민연금·건강보험·고용보험은 서로 다른 확인된 산정기준을 사용해요. 상하한을 적용한 공단 기준,
    절사·감면·정산은 별도 확인하며 세금은 자동 계산하지 않아요. 실제 원장에 반영하지 않아요.
  </p>
  <p class="cap muted">
    근거: 국민연금공단 2026 보험료율, 건강보험공단 2026년도 인상 안내, 고용노동부 고용보험 안내,
    고용산재보험료징수법 제13조.
  </p>
</details>
