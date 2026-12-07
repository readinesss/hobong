<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { prefs } from '../../lib/app/prefs.svelte.ts';
  import { clock } from '../../lib/app/clock.svelte.ts';
  import { life } from '../../lib/app/life.svelte.ts';
  import { mainPlayStyle } from '../../lib/character/family-profile.ts';
  import {
    effectivePersonality,
    memoryPersonality,
  } from '../../lib/character/memory-personality.ts';
  import { companionRoutine, routineIdle } from '../../lib/character/play-style.ts';
  import { companionMoment, companionEventIdle } from '../../lib/character/companion-context.ts';
  import { companionHobby } from '../../lib/character/life-album.ts';
  import { nextIdle, type IdleAction } from '../../lib/character/nest.ts';
  import { departWorld } from '../../lib/fx/world-departure.ts';
  import { env } from '../../lib/fx/core.ts';
  import NestDialog from './NestDialog.svelte';
  import { LINES } from '../../lib/lines.ts';
  import { attachParallax } from '../../lib/fx/parallax.ts';
  import { attachPetting, type PetPose } from '../../lib/fx/petting.ts';
  import { getSprite } from '../../lib/character/sprites.ts';
  import { formatDday, josa } from '../../lib/app/format.ts';
  import { nav } from '../../lib/app/nav.svelte.ts';
  import { worldLaunch } from '../../lib/app/world-launch.svelte.ts';
  import { app } from '../../lib/app/state.svelte.ts';
  import { lookName } from '../../lib/character/customize.ts';
  import { itemsAt, resolveLook } from '../../lib/character/look.ts';
  import { characterRules } from '../../lib/character/rules.ts';
  import { view } from '../../lib/app/view.svelte.ts';
  import { formatKorean } from '../../lib/calc/date.ts';
  import Hobong360Dialog from '../../lib/ui/Hobong360Dialog.svelte';
  import GameDialog from './GameDialog.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import Progress from '../../lib/ui/Progress.svelte';
  import Sprite from '../../lib/ui/Sprite.svelte';
  import Win from '../../lib/ui/Win.svelte';

  interface Props {
    /** 무대 바로 아래(호봉이의 한마디 자리)에 끼울 것: 임용정보 패키지 안내 */
    nudge?: Snippet;
  }
  let { nudge }: Props = $props();

  let scale = $state(4);
  /** 돌려 보기(#22) 창. 홈 무대 자체는 돌리지 않는다(무대의 끌기는 쓰다듬기 #25 자리) */
  let turning = $state(false);
  /** 쉬어 가기 미니게임(#55) 창 */
  let playing = $state(false);
  /** 호봉이가 월드로 날아가는 중. 월드 창은 App 최상위가 연다(W0-01) */
  let departing = $state(false);
  let cancelDeparture: (() => void) | undefined;
  function enterWorld(event: MouseEvent) {
    if (departing || worldLaunch.request) return;
    if (event.currentTarget instanceof HTMLElement)
      event.currentTarget.focus({ preventScroll: true });
    departing = true;
    cancelDeparture = departWorld(
      petEl?.querySelector('canvas') ?? null,
      look,
      (animated) => {
        departing = false;
        worldLaunch.show(pending ? look : view.baseLook, animated);
      },
      () => {
        departing = false;
      },
    );
  }
  onMount(() => () => cancelDeparture?.());
  let seniorNotice = $state(false);
  const seniorEligible = $derived(
    view.senior.applicable &&
      !view.retired &&
      view.senior.qualifyDate !== null &&
      view.senior.qualifyDate <= view.today,
  );
  let nesting = $state(false);
  let idleAction = $state<IdleAction | null>(null);
  const style = $derived(
    mainPlayStyle(
      prefs.value.nest?.playStyle,
      prefs.value.nest?.followMemory,
      life.value.memories,
      clock.today,
    ),
  );
  onMount(() => life.load());

  const hour = $derived(clock.now.getHours());
  const hobby = $derived(companionHobby(life.value, clock.today).hobby);
  const moment = $derived(companionRoutine(style, hour, hobby));
  const event = $derived(
    companionMoment(
      {
        retired: view.retired,
        raise: view.raisedToday && !view.retired,
        promotion:
          !view.retired &&
          view.profile.rankDate === view.today &&
          view.profile.hireDate !== view.today,
        firstDay: !view.retired && view.profile.hireDate === view.today,
        anniversary: view.anniversaryYears !== null,
        leave: view.todayLeaveRecords.length > 0 && !view.retired,
        payday: view.isPayday,
      },
      style,
    ),
  );

  // 선택형 동작, 타이머 하나. 입력과 숨김 상태에서는 중단하고 재생을 몰아서 하지 않는다.
  $effect(() => {
    const nest = prefs.value.nest;
    if (!nest?.autonomous) return;
    const personality = effectivePersonality(nest, memoryPersonality(life.value.memories));
    let timer: ReturnType<typeof setTimeout>;
    let previous: IdleAction | null = null;
    const quiet = () => {
      clearTimeout(timer);
      idleAction = null;
      if (!document.hidden) timer = setTimeout(act, 90_000 + Math.random() * 150_000);
    };
    function act() {
      const box = stageEl?.getBoundingClientRect();
      if (
        document.hidden ||
        !box ||
        box.bottom <= 0 ||
        box.top >= window.innerHeight ||
        env.reduced ||
        document.documentElement.hasAttribute('data-modal') ||
        document.activeElement?.matches('input, textarea, select, [contenteditable]')
      ) {
        quiet();
        return;
      }
      idleAction = event
        ? companionEventIdle(event.event, previous)
        : moment
          ? routineIdle(moment, previous)
          : nextIdle(personality, previous);
      previous = idleAction;
      timer = setTimeout(quiet, 2000);
    }
    quiet();
    document.addEventListener('visibilitychange', quiet);
    document.addEventListener('pointerdown', quiet);
    document.addEventListener('keydown', quiet);
    return () => {
      clearTimeout(timer);
      idleAction = null;
      document.removeEventListener('visibilitychange', quiet);
      document.removeEventListener('pointerdown', quiet);
      document.removeEventListener('keydown', quiet);
    };
  });

  /** 호봉이와 놀기(#25): 눈 따라오기·웃음·폴짝·하트. 그리기는 Sprite 가 pose 로 한다 */
  let pet = $state<PetPose | null>(null);
  /** 쓰다듬었을 때의 한마디(2.8초). 말풍선은 aria-live 라 낭독기가 읽는다 */
  let petLine = $state<string | null>(null);
  let stageEl = $state<HTMLElement>();
  let petEl = $state<HTMLButtonElement>();

  onMount(() => {
    if (!stageEl || !petEl) return;
    const stage = stageEl;
    const button = petEl;
    const parallax = attachParallax(stage, () => scale);
    const petting = attachPetting(button, {
      eyeCenter() {
        const canvas = button.querySelector('canvas');
        const body = getSprite(look.form.body);
        const [ex, ey] = body?.anchors.eyes ?? [24, 26];
        const r = (canvas ?? button).getBoundingClientRect();
        const s = r.width / 48 || scale;
        return { x: r.left + (ex + 0.5) * s, y: r.top + (ey + 0.5) * s };
      },
      canGaze: () => look.eyes === characterRules.eyes.default,
      onChange(p) {
        pet = { gaze: { ...p.gaze }, smile: p.smile, hop: p.hop, heart: p.heart };
      },
      onLine(text) {
        petLine = text;
      },
      lines: LINES.pet,
      tiredLine: LINES.petTired[0] ?? '',
    });
    return () => {
      petting.detach();
      parallax.detach();
    };
  });

  onMount(() => {
    const wide = window.matchMedia('(min-width: 1100px)');
    const compact = window.matchMedia('(min-width: 720px) and (max-width: 799px)');
    const update = () => {
      scale = wide.matches ? 5 : compact.matches ? 3 : 4;
    };
    update();
    wide.addEventListener('change', update);
    compact.addEventListener('change', update);
    return () => {
      wide.removeEventListener('change', update);
      compact.removeEventListener('change', update);
    };
  });

  /**
   * 승급·승진 연출이 끝 장면에 닿기 전에는 오르기 전 호봉·모습을 보여 준다
   * (대화상자 뒤로 비치는 상태창이 결과를 먼저 알려 주지 않게). 끝 장면에 닿으면 새 값으로 바뀐다.
   */
  const pending = $derived(app.celebration && !app.celebrationRevealed ? app.celebration : null);
  const look = $derived(
    pending
      ? resolveLook(
          characterRules,
          pending.fromForm,
          pending.fromStep,
          view.look.mood,
          view.characterLook,
          view.propOwner,
        )
      : view.look,
  );
  const shownStep = $derived(pending ? pending.fromStep : view.step);
  const hasGlasses = $derived(
    itemsAt(characterRules, shownStep).some((item) => item.id === 'glasses'),
  );
  function toggleGlasses() {
    const next = { ...view.characterLook };
    if (next.glassesOff) delete next.glassesOff;
    else next.glassesOff = true;
    app.updateLook(next, app.dataGeneration);
  }
  const shownLabel = $derived.by(() => {
    const label = view.homeRankStepLabel;
    if (!pending) return label;
    let before = label.replace(`${pending.toStep}호봉`, `${pending.fromStep}호봉`);
    if (pending.fromRankLabel && pending.toRankLabel)
      before = before.replace(pending.toRankLabel, pending.fromRankLabel);
    return before;
  });
  /** '직급'·'계급'·'직무등급' */
  const rankNoun = $derived(view.careerRules.ladder?.noun ?? '계급');
  const raise = $derived(view.raiseProgress);
  const wearing = $derived(
    look.wearing.map((w) => (w.tint ? `${w.name}(${w.tint})` : w.name)).join(', '),
  );
  const unlockNote = $derived.by(() => {
    const next = view.nextUnlock;
    if (!next || !view.nextRaise) return '';
    return next.step === view.nextRaise.toStep
      ? ` · 새 소품 "${next.name}"`
      : ` · 다음 소품 "${next.name}"${josa(next.name, '은', '는').slice(next.name.length)} ${next.step}호봉`;
  });
</script>

<Win title="상태창" icon="icon-tiger" id="status" area="status">
  {#snippet aside()}
    <div class="row status-tools">
      <span>{look.moodLabel}</span>
      <button
        type="button"
        class="btn small"
        id="status-nest"
        aria-label="호봉이의 둥지"
        onclick={() => (nesting = true)}
      >
        둥지
      </button>
    </div>
  {/snippet}
  <div class="status">
    <div class="stage" bind:this={stageEl}>
      <p class="bubble" aria-live="polite">{petLine ?? event?.line ?? moment?.line ?? view.line}</p>
      <!-- 쓰다듬기(#25): 누르면(탭·Enter·Space) 폴짝 뛰고 하트와 한마디. 마우스를 올리면 웃고 눈이 따라온다.
           press 신호는 내지 않고(data-fx-quiet) 자기 신호 'pet' 을 낸다 -->
      <div class="pet-wrap">
        <button
          type="button"
          class="pet"
          data-idle={idleAction}
          bind:this={petEl}
          data-fx-quiet
          data-tip="쓰다듬기"
          aria-label="호봉이 쓰다듬기. {lookName(characterRules, look)}, {look.moodLabel}"
        >
          <Sprite
            {look}
            {scale}
            pose={{ ...pet, smile: pet?.smile || (event?.smile ?? moment?.smile) }}
            label="호봉이. {lookName(characterRules, look)}, {look.moodLabel}"
          />
        </button>
        {#if seniorEligible}
          <button
            type="button"
            class="senior-medal"
            aria-label="대우공무원"
            aria-expanded={seniorNotice}
            onclick={() => (seniorNotice = !seniorNotice)}
          >
            <svg viewBox="0 0 16 16" shape-rendering="crispEdges" width="32" height="32">
              <path fill="#365b85" d="M4 0h3v5H4zM9 0h3v5H9zM5 5h6v3H5z" />
              <path fill="#8c571f" d="M5 6h6v2h2v6h-2v2H5v-2H3V8h2z" />
              <path fill="#f3ce67" d="M6 7h4v2h2v4h-2v2H6v-2H4V9h2z" />
              <path fill="#fff2ac" d="M7 9h2v4H7zM6 10h4v2H6z" />
            </svg>
          </button>
        {/if}
      </div>
      {#if seniorEligible && seniorNotice}
        <p class="cap" role="status">
          대우공무원 · 근무기간 요건 충족. 실제 선발 여부는 인사기록을 확인해 주세요.
        </p>
      {/if}
    </div>

    {#if moment && !event}
      <p class="cap">{style ? style + ' · ' : ''}{moment.activity}</p>
    {/if}
    {#if nudge}{@render nudge()}{/if}

    <div class="stack wide info">
      <div class="stack">
        <div class="row wrap who">
          <span class="tag blue">{look.form.name}</span>
          <span class="nick">{view.profile.nickname}</span>
          <!-- 돌려 보기(#22): 무대 바로 아래, 글자와 함께 늘 보이게(무대 구석의 아이콘만으로는 '새로 고침'처럼 읽혔다).
               무대 자체는 돌리지 않는다(무대의 끌기는 쓰다듬기 #25 자리) -->
          <button
            type="button"
            class="btn small turn"
            id="status-turn"
            onclick={() => (turning = true)}
            aria-label="호봉이 돌려 보기"
          >
            <Icon name="icon-turn" /> 돌려 보기
          </button>
          <!-- 쉬어 가기(#55): 호봉이와 짧은 미니게임 한 판. 점수는 놀이 점수(돈·연가와 관계없음) -->
          <button
            type="button"
            class="btn primary"
            id="status-game"
            onclick={() => (playing = true)}
            aria-label="쉬어 가기: 호봉이 결재 받기 미니게임"
          >
            <Icon name="icon-coffee" /> 미니게임 시작
          </button>
          <button type="button" class="btn" aria-disabled={departing} onclick={enterWorld}>
            {departing ? '호봉이 출발 중…' : '호봉월드 입장'}
          </button>
        </div>
        {#if view.showIdentityHome && view.seriesHomeText}
          <!-- 직렬은 소속을 짐작하게 할 수 있다. 설정 '홈에 직렬·계급 이름 보이기'를 켰을 때만 -->
          <p class="cap" id="status-series">{view.seriesHomeText}</p>
        {/if}
        <p class="big level">
          {shownLabel}{#if !view.raisesAutomatically}<span class="cap muted"> (입력값) </span>{/if}
        </p>
        <p class="cap muted">{look.form.blurb}</p>
        {#if hasGlasses}
          <button type="button" class="btn small" onclick={toggleGlasses}>
            {view.characterLook.glassesOff ? '안경 다시 쓰기' : '안경 벗기'}
          </button>
        {/if}
      </div>

      {#if view.careerRules.rankProblem}
        <div class="note warn stack" id="status-rank-problem">
          <p>
            {view.careerRules.rankProblem === 'missing'
              ? `${josa(rankNoun, '을', '를')} 골라 주세요. 아직 ${josa(rankNoun, '을', '를')} 고르지 않아 봉급·승진을 계산하지 않았어요.`
              : `${josa(rankNoun, '을', '를')} 다시 골라 주세요. 저장된 값이 이 직종의 ${rankNoun} 목록에 없어 봉급·승진을 계산하지 않았어요.`}
          </p>
          <div class="btn-row">
            <button
              type="button"
              class="btn small"
              onclick={() => {
                nav.editProfileRequested = true;
                nav.go('settings');
              }}
            >
              내 정보 고치기
            </button>
          </div>
        </div>
      {/if}

      {#if view.maxStep !== null}
        {@const maxStep = view.maxStep}
        <div class="stack">
          <div class="pips" role="img" aria-label="호봉 {shownStep}, 최고 {maxStep}호봉">
            {#each { length: maxStep } as _, i (i)}
              <i class:on={i < shownStep}></i>
            {/each}
          </div>
          <p class="cap muted">깃 {shownStep} / {maxStep}{wearing ? ` · ${wearing}` : ''}</p>
        </div>
      {:else if wearing}
        <p class="cap muted">{wearing}</p>
      {/if}

      {#if raise && view.nextRaise}
        <div class="stack">
          <div class="kv">
            <span>다음 승급까지</span>
            <span class="num"><strong>{formatDday(view.today, raise.next)}</strong></span>
          </div>
          <Progress
            value={raise.ratio}
            label="다음 승급까지의 진행률"
            valueText="{Math.round(raise.ratio * 100)}%, {raise.left}일 남음"
            tone="gold"
          />
          <p class="cap muted">
            {formatKorean(raise.next)}에 {view.nextRaise.toStep}호봉{unlockNote}
          </p>
        </div>
      {:else if view.noRaiseReason === 'retire'}
        <p class="note">
          {view.retired
            ? '정년퇴직하셨어요. 긴 길을 끝까지 걸어오셨어요.'
            : '정년퇴직일 전에 남은 정기승급이 없어요.'}
        </p>
      {:else if view.noRaiseReason === 'manual'}
        <p class="note" class:warn={view.manualRaiseOverdue} id="status-manual-raise">
          {view.manualRaiseOverdue
            ? `입력한 다음 승급일(${formatKorean(view.profile.nextStepDate, false)})이 지났어요. 내 정보에서 호봉을 고쳐 주세요.`
            : `다음 승급일(입력한 날)은 ${formatKorean(view.profile.nextStepDate, false)}이에요. 승급은 자동으로 계산하지 않아요.`}
        </p>
      {:else if view.noRaiseReason === 'payOff' && view.careerRules.rankProblem}
        <!-- 위 상자가 이미 계급을 골라 달라고 한다(같은 말을 두 번 하지 않는다) -->
      {:else if view.noRaiseReason === 'payOff'}
        <p class="note">다음 승급은 봉급표를 정한 뒤 셀 수 있어요. {view.payOff?.reason ?? ''}</p>
      {:else}
        <p class="note">최고호봉이에요. 여기까지 오신 걸 축하해요.</p>
      {/if}
    </div>
  </div>
</Win>

{#if nesting}
  <NestDialog {look} onclose={() => (nesting = false)} />
{/if}

{#if turning}
  <Hobong360Dialog
    {look}
    label="호봉이. {lookName(characterRules, look)}, {look.moodLabel}"
    onclose={() => (turning = false)}
  />
{/if}

{#if playing}
  <GameDialog look={view.look} onclose={() => (playing = false)} />
{/if}

<style>
  .pet-wrap {
    position: relative;
  }
  .senior-medal {
    position: absolute;
    bottom: 22%;
    right: 17%;
    min-width: 44px;
    min-height: 44px;
    padding: 4px;
    background: transparent;
    border: 0;
    cursor: pointer;
    touch-action: manipulation;
  }
  .status-tools {
    gap: 6px;
  }
  .status {
    display: grid;
    gap: 12px;
  }
  .stage {
    display: grid;
    justify-items: center;
    align-content: end;
    gap: 6px;
    min-height: 252px;
    padding: 12px 9px 0;
    margin: var(--u);
    background: linear-gradient(
      var(--stage) 0 calc(100% - 27px),
      var(--stage-ground) calc(100% - 27px) 100%
    );
    box-shadow: var(--frame);
    overflow: hidden;
  }
  /* 호봉이 쓰다듬기 단추: 모양은 그림 그대로(버튼 테두리 없음), 포커스 링만 */
  .pet {
    position: relative;
    display: block;
    padding: 0;
    margin: 0;
    border: 0;
    background: none;
    color: inherit;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
  }
  .pet[data-idle='sway'] :global(canvas) {
    animation: nest-sway 2s ease-in-out;
  }
  .pet[data-idle='hop'] :global(canvas) {
    animation: nest-hop 2s ease-in-out;
  }
  .pet[data-idle='peek'] :global(canvas) {
    animation: nest-peek 2s ease-in-out;
  }
  :global(html[data-modal]) .pet :global(canvas),
  :global(html[data-motion='reduced']) .pet :global(canvas),
  .pet:hover :global(canvas),
  .pet:focus :global(canvas) {
    animation: none;
  }
  @media (prefers-reduced-motion: reduce) {
    .pet[data-idle] :global(canvas) {
      animation: none;
    }
  }
  @keyframes nest-sway {
    0%,
    100% {
      transform: none;
    }
    35% {
      transform: rotate(-3deg);
    }
    65% {
      transform: rotate(3deg);
    }
  }
  @keyframes nest-hop {
    0%,
    50%,
    100% {
      transform: none;
    }
    25%,
    75% {
      transform: translateY(-8px);
    }
  }
  @keyframes nest-peek {
    0%,
    100% {
      transform: none;
    }
    50% {
      transform: translateX(6px);
    }
  }
  .bubble {
    position: relative;
    max-width: 100%;
    padding: 6px 12px;
    margin: var(--u) var(--u) 9px;
    background: var(--bubble);
    color: #1a1c2c;
    box-shadow:
      0 calc(var(--u) * -1) 0 0 #1a1c2c,
      0 var(--u) 0 0 #1a1c2c,
      calc(var(--u) * -1) 0 0 0 #1a1c2c,
      var(--u) 0 0 0 #1a1c2c;
    text-align: center;
  }
  /* 말풍선 꼬리: 말풍선 아래 테두리 위에 겹쳐 그려 테두리를 끊고, 말풍선과 이어진 꼬리로 보이게 한다 */
  .bubble::after {
    content: '';
    position: absolute;
    left: calc(50% - 3px);
    bottom: -6px;
    width: 6px;
    height: 6px;
    background: var(--bubble);
    box-shadow:
      -3px 0 0 0 #1a1c2c,
      3px 0 0 0 #1a1c2c,
      0 3px 0 0 #1a1c2c;
  }
  .who {
    margin: 0;
  }
  /* 돌려 보기: 이름 줄 오른쪽 끝(좁으면 다음 줄로) */
  .turn {
    margin-left: auto;
  }
  .nick {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .level {
    white-space: nowrap;
  }
  .pips {
    display: flex;
    flex-wrap: wrap;
    gap: 3px;
  }
  .pips i {
    width: 9px;
    height: 12px;
    background: var(--panel-2);
    box-shadow: inset 0 0 0 3px var(--ink-2);
    opacity: 0.55;
  }
  .pips i.on {
    background: var(--gold);
    box-shadow: inset 0 0 0 3px var(--c3);
    opacity: 1;
  }
  @media (min-width: 720px) and (max-width: 799px) {
    .stage {
      min-height: 204px;
    }
  }
  @media (min-width: 1100px) {
    .stage {
      min-height: 312px;
    }
  }
  @media (forced-colors: active) {
    .bubble {
      border: var(--u) solid CanvasText;
    }
    .bubble::after {
      display: none;
    }
    .pips i {
      border: 1px solid CanvasText;
      opacity: 1;
    }
    .pips i.on {
      forced-color-adjust: none;
      background: Highlight;
    }
  }
</style>
