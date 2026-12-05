<script lang="ts">
  import Money from '../../lib/ui/Money.svelte';
  import { manualLeaveBalance, type WorkRecord } from '../../lib/character/life.ts';
  import {
    monthlyRecordedPay,
    nextRegularPayday,
    workPeriod,
  } from '../../lib/character/work-period.ts';

  import LaborPremium from './LaborPremium.svelte';
  import WeeklyHolidayPay from './WeeklyHolidayPay.svelte';
  import AnnualLeaveReference from './AnnualLeaveReference.svelte';
  import SeveranceReference from './SeveranceReference.svelte';
  import WorkerInsuranceReference from './WorkerInsuranceReference.svelte';
  import { LABOR_REFERENCE_READY } from '../../lib/calc/labor-reference-status.ts';

  let { work, today }: { work: WorkRecord; today: string } = $props();
  const period = $derived(workPeriod(work, today));
  const balance = $derived(manualLeaveBalance(work, today));
  const payday = $derived(nextRegularPayday(work, today));
  const paid = $derived(monthlyRecordedPay(work, today));
  const unitNames: Record<WorkRecord['payUnit'], string> = {
    month: '월급',
    hour: '시급',
    day: '일급',
    year: '연봉',
  };
</script>

<fieldset class="stack">
  <legend>{work.role === 'intern' ? '인턴 생활 홈' : '나의 근무 생활 홈'}</legend>
  <p>현재 일터 기간: {period.elapsed === null ? '미확인' : period.elapsed + '일'}</p>
  {#if period.remaining !== null}
    <p>
      {period.remaining > 0
        ? '계약 종료 D-' + period.remaining
        : period.remaining === 0
          ? '계약 종료 D-day'
          : '계약 종료일 경과 ' + -period.remaining + '일'}
    </p>
  {:else}
    <p>계약 종료일 미확인 또는 미정</p>
  {/if}
  {#if period.progress !== null}
    <p>계약 진행률 {period.progress}%</p>
    <progress max="100" value={period.progress} aria-label="계약 진행률"></progress>
  {/if}
  <p>
    계약 {unitNames[work.payUnit]}:
    <Money value={work.pay} />
  </p>
  {#if payday}
    <p>정기 급여일 {payday.remaining === 0 ? 'D-day' : 'D-' + payday.remaining} · {payday.date}</p>
  {:else}
    <p>다음 정기 급여일 미확인</p>
  {/if}
  <p>이번 달 지급 기록: <Money value={paid} /></p>
  <p class="cap muted">
    급여일은 입력한 날짜의 참고값이에요. 짧은 달은 말일로 가정하며 휴일 조정·퇴직 정산은 별도예요.
    지급 기록은 보수명세와 합산하지 않아요.
  </p>
  <p>오늘 기준 휴가 잔액: {balance === null ? '미확인' : balance + '분'}</p>
  <p class="cap muted">
    입력한 계약의 달력 날짜 기준이에요. 법정 근속·실제 출근일·수료 확정·실수령액과는 별도예요.
  </p>
  {#if work.role === 'worker' || work.role === 'intern' || work.role === 'fixedWorker' || work.role === 'publicEmployee' || work.role === 'employee'}
    {#if LABOR_REFERENCE_READY}
      <LaborPremium />
      <WeeklyHolidayPay />
      <AnnualLeaveReference />
      <SeveranceReference />
      <WorkerInsuranceReference />
    {:else}
      <p class="cap muted" id="labor-reference-pending">
        근로기준법 참고 계산(가산임금·주휴수당·연차·퇴직금·4대 보험)은 준비 중이에요. 법령 원문과
        대조하는 체계를 갖춘 뒤에 열어요. 지금은 기관이나 사업장이 확인해 준 금액을 직접 기록해
        주세요.
      </p>
    {/if}
  {/if}
</fieldset>
