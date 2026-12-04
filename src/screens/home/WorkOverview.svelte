<script lang="ts">
  import { manualLeaveBalance, type WorkRecord } from '../../lib/character/life.ts';
  import { workPeriod } from '../../lib/character/work-period.ts';

  let { work, today }: { work: WorkRecord; today: string } = $props();
  const period = $derived(workPeriod(work, today));
  const balance = $derived(manualLeaveBalance(work, today));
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
    {work.pay === null ? '미확인' : work.pay.toLocaleString() + '원'}
  </p>
  <p>오늘 기준 휴가 잔액: {balance === null ? '미확인' : balance + '분'}</p>
  <p class="cap muted">
    입력한 계약의 달력 날짜 기준이에요. 법정 근속·실제 출근일·수료 확정·실수령액과는 별도예요.
  </p>
</fieldset>
