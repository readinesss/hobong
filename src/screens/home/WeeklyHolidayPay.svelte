<script lang="ts">
  import { weeklyHolidayPay } from '../../lib/calc/weekly-holiday-pay.ts';

  let confirmed = $state(false);
  let scheduledMinutes = $state<number | undefined>();
  let ordinaryDays = $state<number | undefined>();
  let hourly = $state<number | undefined>();
  const amount = $derived(weeklyHolidayPay({ confirmed, scheduledMinutes, ordinaryDays, hourly }));
</script>

<details class="stack">
  <summary>주휴수당 참고 계산</summary>
  <p class="cap muted">
    4주 전체의 소정근로시간이 확인된 통상적인 근무 형태만 계산해요. 4주 미만 계약이나 특례는 별도로
    확인해야 해요.
  </p>
  <label>
    <input type="checkbox" bind:checked={confirmed} />
    유급 주휴 적용과 해당 주 개근 요건을 확인했어요.
  </label>
  {#if confirmed}
    <label class="stack">
      4주 소정근로시간 합계 (분)
      <input class="input" type="number" min="0" max="9600" bind:value={scheduledMinutes} />
    </label>
    <label class="stack">
      비교 통상근로자의 4주 소정근로일수
      <input class="input" type="number" min="1" max="28" bind:value={ordinaryDays} />
    </label>
    <label class="stack">
      주휴 계산용 확인 시급 (원)
      <input class="input" type="number" min="1" max="1000000000" bind:value={hourly} />
    </label>
    <p>1회 주휴 참고액: {amount === null ? '미확인' : amount.toLocaleString() + '원'}</p>
  {/if}
  <p class="cap muted">
    주 평균 15시간 미만 또는 이 계산의 지원 범위 밖이면 미확인으로 남겨요. 기존 월급에 포함된
    주휴수당을 다시 더하지 않아요. 실제 원장에는 저장하지 않아요.
  </p>
  <p class="cap muted">
    근거: 근로기준법 제18조·제55조, 시행령 제30조, 고용노동부 2025. 2. 6. 안내.
  </p>
</details>
