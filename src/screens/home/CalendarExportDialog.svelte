<script lang="ts">
  /**
   * 달력 파일로 받기(#36). 홈 '다가오는 일정' 창에서 연다.
   * 고른 묶음·기간·알림으로 .ics 를 브라우저 안에서 만들어 내려받는다(외부 요청 없음). 고른 값은 저장하지 않는다.
   * 날짜는 홈과 같은 계산(일정·월급날·보너스)에서 오고, 금액·자세한 제목은 켤 때만 들어간다.
   */
  import { tick } from 'svelte';
  import { emitCue } from '../../lib/fx/cues.ts';
  import { josa } from '../../lib/app/format.ts';
  import { detectCapabilities, downloadText } from '../../lib/app/files.ts';
  import { app } from '../../lib/app/state.svelte.ts';
  import { calendar, view } from '../../lib/app/view.svelte.ts';
  import { clock } from '../../lib/app/clock.svelte.ts';
  import { yearOf } from '../../lib/calc/date.ts';
  import { buildIcs, icsFileName, type IcsAlarm } from '../../lib/calc/ics.ts';
  import {
    collectSchedule,
    rangeText,
    SCHEDULE_GROUPS,
    scheduleRangeEnd,
    type ScheduleGroup,
    type ScheduleRange,
  } from '../../lib/calc/schedule-export.ts';
  import { rulesFor } from '../../lib/rules/index.ts';
  import ChipRadio from '../../lib/ui/ChipRadio.svelte';
  import Modal from '../../lib/ui/Modal.svelte';

  interface Props {
    onclose: () => void;
  }
  let { onclose }: Props = $props();

  const canDownload = detectCapabilities().download;

  let chosen = $state<Record<ScheduleGroup, boolean>>(
    Object.fromEntries(SCHEDULE_GROUPS.map((g) => [g.id, g.defaultOn])) as Record<
      ScheduleGroup,
      boolean
    >,
  );
  let range = $state<ScheduleRange>('1y');
  let alarm = $state<IcsAlarm>('none');
  let details = $state(false);
  let amounts = $state(false);
  let savedLine = $state('');
  let statusEl = $state<HTMLElement>();

  const hideAmounts = $derived(view.data.settings.hideAmounts);
  /** 봉급을 계산하지 않는 직종이면 넣을 금액이 없다 */
  const hasPay = $derived(view.payOff === null);
  const end = $derived(scheduleRangeEnd(view.today, range, view.retireDate));
  const items = $derived(
    end === null
      ? []
      : collectSchedule({
          rules: rulesFor,
          cal: calendar,
          profile: view.profile,
          payday: view.data.settings.payday,
          today: view.today,
          end,
          retireDate: view.retireDate,
          milestones: view.milestones,
          details,
          amounts: amounts && !hideAmounts && hasPay,
        }),
  );
  const counts = $derived(
    Object.fromEntries(
      SCHEDULE_GROUPS.map((g) => [g.id, items.filter((e) => e.group === g.id).length]),
    ) as Record<ScheduleGroup, number>,
  );
  const picked = $derived(items.filter((e) => chosen[e.group]));
  /** 기간 안에서 공휴일 자료가 없는 첫 해(그 해부터 월급날은 '공휴일 미반영') */
  const gapYear = $derived.by(() => {
    if (end === null) return null;
    for (let y = yearOf(view.today); y <= yearOf(end); y += 1)
      if (!calendar.hasHolidayData(y)) return y;
    return null;
  });

  const rangeOptions = $derived([
    { value: '1y' as const, label: '앞으로 1년' },
    { value: '2y' as const, label: '앞으로 2년' },
    { value: 'retire' as const, label: '정년까지', disabled: view.retireDate === null },
  ]);
  const alarmOptions = [
    { value: 'none' as const, label: '알림 없음' },
    { value: 'eve-9' as const, label: '전날 오전 9시' },
    { value: 'day-9' as const, label: '당일 오전 9시' },
  ];

  function save() {
    if (picked.length === 0) return;
    const text = buildIcs({ name: '호봉 일정', events: picked, stamp: clock.now, alarm });
    const fileName = icsFileName(view.today);
    if (!downloadText(text, fileName, 'text/calendar')) {
      app.toast('이 브라우저에서는 파일로 받을 수 없어요.', 'warn', 'icon-warn');
      return;
    }
    emitCue('card-saved');
    // 받은 안내가 긴 대화상자 아래에 있어도 보이게 그 자리로 굴린다
    void tick().then(() => statusEl?.scrollIntoView({ block: 'nearest' }));
    savedLine = `${josa(fileName, '을', '를')} 받았어요(일정 ${picked.length}개). 달력 앱의 '가져오기'로 넣어 주세요. 다시 받아 넣으면 대부분의 달력 앱이 같은 일정을 겹치지 않게 합쳐요.`;
  }
</script>

<Modal title="달력 파일로 받기" icon="icon-calendar" {onclose} wide>
  <div class="stack wide">
    <p class="cap note" id="ics-privacy">
      달력 앱에 넣으면 그 앱의 서버(구글·애플·마이크로소프트 등)에 올라가 다른 기기나 함께 보는
      사람에게 보일 수 있어요. 그래서 처음에는 금액·호봉·계급·닉네임을 넣지 않고
      '월급날'·'정기승급'처럼 일반적인 이름만 써요.
    </p>

    <fieldset class="stack">
      <legend>넣을 일정</legend>
      {#each SCHEDULE_GROUPS as g (g.id)}
        <label class="switch">
          <input
            type="checkbox"
            checked={chosen[g.id]}
            data-autofocus={g.id === 'payday' ? '' : undefined}
            onchange={(e) => (chosen = { ...chosen, [g.id]: e.currentTarget.checked })}
          />
          <span class="box" aria-hidden="true"></span>
          <span>
            {g.label} <span class="num">{counts[g.id]}개</span>
            <span class="cap muted">{g.hint}</span>
          </span>
        </label>
      {/each}
    </fieldset>

    <div class="stack">
      <span id="ics-range-label">기간</span>
      <ChipRadio
        labelledby="ics-range-label"
        describedby="ics-range-note"
        options={rangeOptions}
        value={range}
        onchange={(v) => (range = v)}
      />
      <p class="cap muted" id="ics-range-note">
        {#if end !== null && end >= view.today}
          {rangeText(view.today, end)}{view.retireDate !== null && end === view.retireDate
            ? '(정년퇴직일)'
            : ''}.
        {/if}
        월급날은 반복 일정 대신 한 달씩 따로 넣어 주말·공휴일에 당겨진 날이 그대로 들어가요.{gapYear !==
        null
          ? ` ${gapYear}년부터는 공휴일 자료가 아직 없어 월급날에 '(공휴일 미반영)'을 붙이고, 명절휴가비 기준일은 넣지 않아요.`
          : ''}
      </p>
    </div>

    <div class="stack">
      <span id="ics-alarm-label">알림</span>
      <ChipRadio
        labelledby="ics-alarm-label"
        describedby="ics-alarm-note"
        options={alarmOptions}
        value={alarm}
        onchange={(v) => (alarm = v)}
      />
      <p class="cap muted" id="ics-alarm-note">
        달력 앱에 따라 파일의 알림 대신 그 앱의 기본 알림을 쓰기도 해요.
      </p>
    </div>

    <fieldset class="stack">
      <legend>더 넣을 것</legend>
      <label class="switch">
        <input
          type="checkbox"
          checked={details}
          onchange={(e) => (details = e.currentTarget.checked)}
        />
        <span class="box" aria-hidden="true"></span>
        <span>
          자세한 제목 <span class="cap muted">홈처럼 호봉·연가 일수·계급 이름이 보여요</span>
        </span>
      </label>
      {#if hasPay}
        <label class="switch" class:off={hideAmounts}>
          <input
            type="checkbox"
            checked={amounts && !hideAmounts}
            disabled={hideAmounts}
            aria-describedby="ics-amount-note"
            onchange={(e) => (amounts = e.currentTarget.checked)}
          />
          <span class="box" aria-hidden="true"></span>
          <span>
            금액(봉급표 기준 추정치) <span class="cap muted">월 봉급·수당이 그대로 보여요</span>
          </span>
        </label>
        <p class="cap muted" id="ics-amount-note">
          {hideAmounts
            ? '금액 가리기가 켜져 있어 파일에도 금액을 넣지 않아요.'
            : '수당·세금·기여금이 빠진 어림값이라 실제로 받는 돈과 달라요.'}
        </p>
      {/if}
    </fieldset>

    <p class="cap" class:saved={savedLine !== ''} role="status" bind:this={statusEl}>
      {savedLine}
    </p>
    {#if !canDownload}
      <p class="cap note">이 브라우저에서는 파일로 받을 수 없어요.</p>
    {/if}
  </div>

  {#snippet actions()}
    <button type="button" class="btn ghost" onclick={onclose}>닫기</button>
    <button
      type="button"
      class="btn primary"
      disabled={picked.length === 0 || !canDownload}
      onclick={save}
    >
      {picked.length === 0 ? '고른 일정이 없어요' : `일정 ${picked.length}개 받기`}
    </button>
  {/snippet}
</Modal>

<style>
  fieldset {
    border: 0;
    padding: 0;
    margin: 0;
    min-width: 0;
  }
  legend {
    padding: 0;
    margin-bottom: 3px;
  }
  .note {
    padding: 6px 9px;
    background: var(--panel-2);
  }
  .saved {
    padding: 6px 9px;
    background: var(--panel-2);
    color: var(--ink);
  }
  .off {
    opacity: 0.6;
    cursor: not-allowed;
  }
</style>
