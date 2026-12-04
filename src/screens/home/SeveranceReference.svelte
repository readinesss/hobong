<script lang="ts">
  import { severanceReference } from '../../lib/calc/severance-reference.ts';

  let confirmed = $state(false);
  let days = $state<number | undefined>();
  let average = $state<number | undefined>();
  let ordinary = $state<number | undefined>();
  const amount = $derived(severanceReference(confirmed, days, average, ordinary));
</script>

<details class="stack">
  <summary>퇴직금 참고 계산</summary>
  <p class="cap muted">
    퇴직금제도 기준의 세전 참고액이에요. 확정기여형(DC) 퇴직연금과 중간정산 이력 등은 별도로
    확인해요.
  </p>
  <label>
    <input type="checkbox" bind:checked={confirmed} />
    퇴직금제도 적용, 계속근로 1년 이상 및 주 15시간 요건을 확인했어요.
  </label>
  {#if confirmed}
    <label class="stack">
      확인된 퇴직금 산정용 계속근로일수
      <input class="input" type="number" min="365" max="36600" bind:value={days} />
    </label>
    <label class="stack">
      확인된 1일 평균임금 (원)
      <input class="input" type="number" min="0" max="100000000" step="any" bind:value={average} />
    </label>
    <label class="stack">
      확인된 1일 통상임금 (원)
      <input class="input" type="number" min="0" max="100000000" step="any" bind:value={ordinary} />
    </label>
    <p>퇴직금 세전 참고액: {amount === null ? '미확인' : amount.toLocaleString() + '원'}</p>
  {/if}
  <p class="cap muted">
    두 일 임금 중 큰 값 × 30 × 계속근로일수 ÷ 365, 원 단위 반올림. 달력 일수만으로 자격을
    확정하지 않아요. 임금 산정 제외기간·상여금·중간정산 등은 입력 전 확인해요.
  </p>
  <p class="cap muted">근거: 근로자퇴직급여 보장법 제4조·제8조 및 고용노동부 퇴직금 계산 안내.</p>
</details>
