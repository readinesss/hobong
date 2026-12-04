<script lang="ts">
  import { laborPremium } from '../../lib/calc/labor-premium.ts';

  let applicable = $state(false);
  let hourly = $state<number | undefined>();
  let overtime = $state<number | undefined>(0);
  let night = $state<number | undefined>(0);
  let holiday = $state<number | undefined>(0);
  let holidayExcess = $state<number | undefined>(0);
  const premium = $derived(
    laborPremium({ applicable, hourly, overtime, night, holiday, holidayExcess }),
  );
</script>

<details class="stack">
  <summary>연장·야간·휴일 가산임금 참고 계산</summary>
  <p class="cap muted">
    근로기준법 제56조 적용 여부와 통상시급을 확인한 경우만 계산해요. 계약 시급과 통상시급이 같다고
    가정하지 않아요.
  </p>
  <label>
    <input type="checkbox" bind:checked={applicable} />
    제56조 적용 대상임을 확인했어요.
  </label>
  {#if applicable}
    <label class="stack">
      확인한 통상시급 (원)
      <input class="input" type="number" min="1" max="1000000000" bind:value={hourly} />
    </label>
    <label class="stack">
      휴일 제외 법정 연장근로 (분)
      <input class="input" type="number" min="0" max="44640" bind:value={overtime} />
    </label>
    <label class="stack">
      야간근로 (분, 22시~06시)
      <input class="input" type="number" min="0" max="44640" bind:value={night} />
    </label>
    <label class="stack">
      휴일근로 하루 8시간 이내분 합계 (분)
      <input class="input" type="number" min="0" max="44640" bind:value={holiday} />
    </label>
    <label class="stack">
      휴일근로 하루 8시간 초과분 합계 (분)
      <input class="input" type="number" min="0" max="44640" bind:value={holidayExcess} />
    </label>
    <p class="cap muted">
      휴일근로는 날짜별로 나누어 입력해요. 야간 시간은 다른 근로시간과 겹쳐도 가산해요. 한 달 이내
      시간만 넣고 해당 없는 항목은 0으로 두세요.
    </p>
    <p>
      가산분 참고액: {premium === null ? '미확인' : premium.toLocaleString() + '원'}
    </p>
  {/if}
  <p class="cap muted">
    기본임금·주휴수당·세금·보험은 제외한 최소 가산분 참고액이에요. 원 단위 반올림을 사용하며
    기관의 실제 지급액과 다를 수 있어요. 저장하거나 실제 원장에 합산하지 않아요.
  </p>
  <p class="cap muted">근거: 근로기준법 제56조, 2026년 10월 8일 시행 판본.</p>
</details>
