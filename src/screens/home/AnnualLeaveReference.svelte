<script lang="ts">
  import { annualLeaveDays, partTimeLeaveHours } from '../../lib/calc/annual-leave-reference.ts';

  let confirmed = $state(false);
  let years = $state<number | undefined>();
  let attendance = $state<'annual' | 'monthly'>('monthly');
  let months = $state<number | undefined>();
  let partTime = $state(false);
  let workerMinutes = $state<number | undefined>();
  let ordinaryMinutes = $state<number | undefined>();
  const days = $derived(annualLeaveDays(confirmed, years, attendance, months));
  const hours = $derived(
    partTimeLeaveHours(days, workerMinutes, ordinaryMinutes, attendance === 'monthly'),
  );
</script>

<details class="stack">
  <summary>법정 연차 발생량 참고 계산</summary>
  <p class="cap muted">
    근로기준법 제60조 적용 대상의 참고 계산이에요. 기관별 회계연도와 실제 연차 잔액은 별도로
    확인해요.
  </p>
  <label>
    <input type="checkbox" bind:checked={confirmed} />
    적용 대상이며 발생 요건과 근로관계 존속을 확인했어요.
  </label>
  {#if confirmed}
    <label class="stack">
      발생 기준일 현재 완료한 계속근로 연수
      <input class="input" type="number" min="0" max="100" bind:value={years} />
    </label>
    <label class="stack">
      확인한 발생 유형
      <select class="input" bind:value={attendance}>
        <option value="monthly">1년 미만 또는 직전 1년 출근율 80% 미만</option>
        <option value="annual">1년 이상 및 직전 1년 출근율 80% 이상</option>
      </select>
    </label>
    {#if attendance === 'monthly'}
      <label class="stack">
        해당 기간 내 발생 요건을 충족한 개근월 수
        <input class="input" type="number" min="0" max="12" bind:value={months} />
      </label>
    {/if}
    <label>
      <input type="checkbox" bind:checked={partTime} />
      단시간근로자의 시간 단위로 환산해요.
    </label>
    {#if partTime}
      <label class="stack">
        나의 평균 주 소정근로시간 (분)
        <input class="input" type="number" min="900" max="2400" bind:value={workerMinutes} />
      </label>
      <label class="stack">
        비교 통상근로자의 주 소정근로시간 (분)
        <input class="input" type="number" min="901" max="2400" bind:value={ordinaryMinutes} />
      </label>
      <p>시간 환산 참고: {hours === null ? '미확인' : hours + '시간'}</p>
      <p class="cap muted">
        4주 평균 및 비교 근로시간이 확인되고 발생 기간 내 근무 형태가 일정한 경우예요.
        발생분별 1시간 미만은 올림해요. 근로시간 변경·특례는 별도 확인해요.
      </p>
      <p class="cap muted">근거: 근로기준법 시행령 제9조 별표 2.</p>
    {:else}
      <p>발생량 참고: {days === null ? '미확인' : days + '일'}</p>
    {/if}
  {/if}
  <p class="cap muted">
    입력한 발생 유형 한 가지의 참고값이에요. 다른 해의 휴가, 사용·소멸·이월·보상은 합산하지 않으며
    실제 휴가 잔액도 수정하지 않아요.
  </p>
  <p class="cap muted">근거: 근로기준법 제60조제1항·제2항·제4항.</p>
</details>
