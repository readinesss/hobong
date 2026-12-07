<script lang="ts">
  import Money from '../../lib/ui/Money.svelte';
  import { onMount, tick, type Snippet } from 'svelte';
  import { clock } from '../../lib/app/clock.svelte.ts';
  import { prefs } from '../../lib/app/prefs.svelte.ts';
  import { life } from '../../lib/app/life.svelte.ts';
  import {
    exportCompanion,
    inspectCompanion,
    mergeCompanion,
    type Companion,
  } from '../../lib/store/companion.ts';
  import { downloadText } from '../../lib/app/files.ts';
  import { app } from '../../lib/app/state.svelte.ts';
  import { accessJourney } from '../../world/save/access.ts';
  import { journeyText } from '../../world/save/journey.ts';
  import {
    createTransferBundle,
    lockTransferBundle,
    openTransferBundle,
    type TransferSections,
  } from '../../lib/store/transfer-bundle.ts';
  import {
    bond,
    DECORATION_NAMES,
    DECORATIONS,
    unlockedDecorations,
    placementOf,
    moveDecoration,
    type Decoration,
    type CareAction,
    type LifeRole,
    emptyLife,
    emptyWork,
    lifeForm,
    readLife,
    recordWork,
    ROLE_NAMES,
    ROLES,
    ROUTE_NAMES,
    ROUTES,
    SCOPES,
    ROOMS,
    ROOM_NAMES,
    workMinutes,
    weeklyWorkMinutes,
    initialLeave,
    type WorkRecord,
  } from '../../lib/character/life.ts';
  import { resolveLook, type Look } from '../../lib/character/look.ts';
  import { worldLaunch } from '../../lib/app/world-launch.svelte.ts';
  import { worldEquipment } from '../../lib/app/world-equipment.svelte.ts';
  import { withAdventureEquipment } from '../../world/appearance/adventure-look.ts';
  import { characterRules } from '../../lib/character/rules.ts';
  import { poseOf } from '../../lib/character/draw.ts';
  import { toRgba } from '../../lib/character/compose.ts';
  import { nextIdle, PERSONALITY_NAMES, type IdleAction } from '../../lib/character/nest.ts';
  import {
    memoryPersonality,
    effectivePersonality,
  } from '../../lib/character/memory-personality.ts';
  import { env } from '../../lib/fx/core.ts';
  import { emitCue } from '../../lib/fx/cues.ts';
  import { workMeeting } from '../../lib/onboarding/meeting.ts';
  import EggStage from '../onboarding/EggStage.svelte';
  import Modal from '../../lib/ui/Modal.svelte';
  import LifeCatalogPicker from '../../lib/ui/LifeCatalogPicker.svelte';
  import RecruitmentPicker from '../../lib/ui/RecruitmentPicker.svelte';
  import PixelNestBackground from '../../lib/ui/PixelNestBackground.svelte';
  import Sprite from '../../lib/ui/Sprite.svelte';
  import NestDialog from './NestDialog.svelte';
  import GameDialog from './GameDialog.svelte';
  import LifeLedger from './LifeLedger.svelte';
  import WorkOverview from './WorkOverview.svelte';
  import { mainPlayStyle } from '../../lib/character/family-profile.ts';
  import { companionRoutine, routineIdle, playReply } from '../../lib/character/play-style.ts';
  import PlayStylePanel from './PlayStylePanel.svelte';
  import LifeAlbumPanel from './LifeAlbumPanel.svelte';
  import { view } from '../../lib/app/view.svelte.ts';
  import {
    companionMoment,
    companionEventIdle,
    workCompanionContext,
  } from '../../lib/character/companion-context.ts';
  import { companionHobby } from '../../lib/character/life-album.ts';
  import { recordedCareer } from '../../lib/character/work-period.ts';
  import RecoveryArchivePanel from './RecoveryArchivePanel.svelte';
  import PayrollDialog from './PayrollDialog.svelte';
  import TutorialDialog from '../onboarding/TutorialDialog.svelte';
  import RequestComposer from '../settings/RequestComposer.svelte';

  let {
    onclose,
    careerLook,
    initialRole,
    standalone = false,
    contact,
  }: {
    onclose: () => void;
    careerLook?: Look;
    initialRole?: LifeRole;
    standalone?: boolean;
    contact?: Snippet;
  } = $props();
  let homeHeading = $state<HTMLHeadingElement>();
  let work = $state<WorkRecord>(emptyWork());
  let editing = $state(false);
  let editBase = '';
  let newEpisode = false;
  let leaveMode = $state<'balance' | 'initial'>('balance');
  let grantDays = $state<number | undefined>();
  let usedDays = $state<number | undefined>();
  let usedExtra = $state<number | undefined>();
  let dayMinutes = $state<number | undefined>();
  let step = $state(0);
  let meetingEgg = $state<ReturnType<typeof EggStage>>();
  let meetingLine = $state('');
  let firstMeeting = $state(false);
  let message = $state('');
  let nesting = $state(false);
  let payrollOpen = $state(false);
  let tutorialOpen = $state(false);
  let playing = $state(false);
  let showCareer = $state(true);
  let showDetails = $state(false);
  let reaction = $state(false);
  let selectedDecoration = $state<Decoration | null>(null);
  let idle = $state<IdleAction | null>(null);
  let sceneEl = $state<HTMLElement>();
  let replacement = $state<string | null>(null);
  let replacementBase = '';
  let replacementAttempt = 0;
  let companion = $state<Companion | null>(null);
  let companionAttempt = 0;
  const memoryLabels: Record<CareAction, string> = {
    care: '교감',
    rest: '휴식',
    learn: '학습',
    play: '놀이',
  };
  let erase = $state(false);
  const data = $derived(life.value);
  const commonLook = $derived(resolveLook(characterRules, lifeForm(data.days.length), 1, 'off'));
  const baseLook = $derived(showCareer && careerLook ? careerLook : commonLook);
  const look = $derived(withAdventureEquipment(baseLook, worldEquipment.value, characterRules));
  const minutes = $derived(workMinutes({ ...work, rest: work.rest ?? null }));
  const todayDone = $derived(data.days.includes(clock.today));
  const career = $derived(recordedCareer(data.history, data.current, clock.today));
  const discovered = $derived(
    memoryPersonality(data.memories, { days: data.days, today: clock.today }),
  );
  const personality = $derived(effectivePersonality(prefs.value.nest, discovered));
  const style = $derived(
    mainPlayStyle(
      prefs.value.nest?.playStyle,
      prefs.value.nest?.followMemory,
      data.memories,
      clock.today,
    ),
  );
  const hour = $derived(clock.now.getHours());
  const hobby = $derived(companionHobby(data, clock.today).hobby);
  const moment = $derived(companionRoutine(style, hour, hobby));
  const event = $derived(companionMoment(workCompanionContext(data.current, clock.today), style));
  const payUnitNames: Record<WorkRecord['payUnit'], string> = {
    month: '월급',
    hour: '시급',
    day: '일급',
    year: '연봉',
  };

  onMount(() => {
    life.load();
    if (standalone) void tick().then(() => homeHeading?.focus());
    if (initialRole && !data.current && life.status === 'saved') {
      begin(false);
      work.role = initialRole;
    }
  });

  $effect(() => {
    const nest = prefs.value.nest;
    if (!nest?.autonomous) return;
    let timer: ReturnType<typeof setTimeout>;
    let previous: IdleAction | null = null;
    const quiet = () => {
      clearTimeout(timer);
      idle = null;
      if (!document.hidden) timer = setTimeout(act, 90_000 + Math.random() * 150_000);
    };
    function act() {
      const bounds = sceneEl?.getBoundingClientRect();
      if (
        document.hidden ||
        !bounds ||
        bounds.bottom <= 0 ||
        bounds.top >= window.innerHeight ||
        env.reduced ||
        editing ||
        nesting ||
        playing ||
        worldLaunch.request ||
        document.activeElement?.matches('input, textarea, select, [contenteditable]')
      ) {
        quiet();
        return;
      }
      idle = event
        ? companionEventIdle(event.event, previous)
        : moment
          ? routineIdle(moment, previous)
          : nextIdle(personality, previous);
      previous = idle;
      timer = setTimeout(quiet, 2000);
    }
    quiet();
    document.addEventListener('visibilitychange', quiet);
    document.addEventListener('pointerdown', quiet);
    document.addEventListener('keydown', quiet);
    return () => {
      clearTimeout(timer);
      idle = null;
      document.removeEventListener('visibilitychange', quiet);
      document.removeEventListener('pointerdown', quiet);
      document.removeEventListener('keydown', quiet);
    };
  });

  function exportWidget() {
    const comp = poseOf(look, { plain: true, tick: 0 });
    if (!comp) {
      message = '모습을 만들지 못했어요.';
      return;
    }
    const rgba = toRgba(comp, characterRules.palette);
    const raw = JSON.stringify({
      format: 'hobong-widget-raster',
      version: 1,
      width: 48,
      height: 48,
      rgba: btoa(String.fromCharCode(...rgba)),
    });
    message = downloadText(raw, 'hobong-widget.json')
      ? '외형 전용 파일을 내려받기 시작했어요. 인사정보나 생활 기록은 포함하지 않아요.'
      : '내려받지 못했어요.';
  }

  function applyLedger(expected: WorkRecord, next: WorkRecord) {
    life.load();
    if (JSON.stringify(data.current) !== JSON.stringify(expected)) {
      message = '다른 탭에서 일터 기록이 바뀌었어요. 다시 확인해 주세요.';
      return false;
    }
    if (!life.set({ ...data, current: next })) {
      message = '기록 한도를 확인해 주세요.';
      return false;
    }
    return true;
  }

  function structuredWork(): WorkRecord {
    const current = data.current ?? emptyWork();
    return {
      ...current,
      conditions: current.conditions.map((item) => ({ ...item })),
      ledger: current.ledger.map((item) => ({ ...item })),
    };
  }

  function begin(newRecord: boolean) {
    life.load();
    editBase = JSON.stringify(data.current);
    work = newRecord ? emptyWork() : structuredWork();
    newEpisode = newRecord;
    leaveMode = work.initialGrant === null ? 'balance' : 'initial';
    dayMinutes = work.initialDayMinutes ?? undefined;
    grantDays =
      work.initialGrant !== null && dayMinutes ? work.initialGrant / dayMinutes : undefined;
    usedDays =
      work.initialUsed !== null && dayMinutes
        ? Math.floor(work.initialUsed / dayMinutes)
        : undefined;
    usedExtra = work.initialUsed !== null && dayMinutes ? work.initialUsed % dayMinutes : undefined;
    firstMeeting = !data.current;
    meetingLine = '';
    editing = true;
    step = 0;
    message = '편한 만큼만 알려 주세요. 빈칸은 미확인으로 남아요.';
  }

  function advanceMeeting() {
    if (step >= 2) return;
    if (firstMeeting) {
      const answer = workMeeting(work.role, step, !!work.start, !!work.end);
      meetingLine = answer.line;
      meetingEgg?.react(answer.reaction);
      emitCue('egg-react');
    }
    step += 1;
  }

  function save() {
    life.load();
    if (editBase !== JSON.stringify(data.current)) {
      message = '다른 탭에서 일터가 바뀌었어요. 현재 초안을 확인하고 다시 열어 주세요.';
      return;
    }
    let draft = {
      ...work,
      rest: work.rest ?? null,
      pay: work.pay ?? null,
      leave: work.leave ?? null,
      payday: work.payday ?? null,
      weeklyDays: work.weeklyDays ?? null,
    };
    if (!newEpisode && data.current && draft.role !== data.current.role) {
      message = '직업이 바뀌면 새로운 일터로 기록해 주세요. 이전 원장을 그대로 보존해요.';
      return;
    }
    if (leaveMode === 'initial') {
      const unit = dayMinutes ?? 0;
      const grant = (grantDays ?? NaN) * unit;
      const used = (usedDays ?? NaN) * unit + (usedExtra ?? 0);
      if (
        !Number.isInteger(unit) ||
        unit < 1 ||
        unit > 1440 ||
        !Number.isInteger(usedDays) ||
        !Number.isInteger(usedExtra ?? 0) ||
        (usedExtra ?? 0) < 0 ||
        (usedExtra ?? 0) >= unit
      ) {
        message = '하루 기준 시간과 이미 사용한 일수·분을 확인해 주세요.';
        return;
      }
      const initialized = initialLeave(draft, grant, used, unit);
      if (!initialized) {
        message = '부여·사용 시간과 확인일을 확인해 주세요.';
        return;
      }
      draft = initialized;
    } else {
      draft = { ...draft, initialGrant: null, initialUsed: null, initialDayMinutes: null };
    }
    const next = recordWork(data, draft);
    if (!next || !life.set(next)) {
      message = '입력값이나 기록 한도를 확인해 주세요. 기존 기록은 유지했어요.';
      return;
    }
    editing = false;
    if (firstMeeting) {
      reaction = true;
      emitCue('greet');
      message = '작은 첫 장을 완성했어요. 이제 하루하루 함께해요!';
    } else {
      message = '우리의 일터 기록을 남겼어요.';
    }
    firstMeeting = false;
  }

  function care(kind: CareAction, action: string) {
    reaction = !reaction;
    const already = todayDone;
    const next = bond(data, clock.today, kind);
    if (next !== data && !life.set(next)) {
      message = '기록을 남기지 못했어요.';
      return;
    }
    message = already
      ? '오늘의 추억은 이미 있어요. 함께하는 시간은 언제나 좋아요!'
      : style
        ? playReply(style, kind)
        : action;
  }

  let bundleBusy = $state(false);
  let bundle = $state<TransferSections | null>(null);
  let bundlePassword = $state('');
  let bundleAttempt = 0;
  async function backupBundle(locked: boolean) {
    if (bundleBusy) return;
    const password = bundlePassword;
    bundlePassword = '';
    bundleBusy = true;
    try {
      life.load();
      if (life.status !== 'saved') throw new Error('unsaved');
      const before = exportCompanion(life.value, prefs.transferSnapshot());
      const personnel = app.exportBackup();
      const world = await accessJourney();
      if (!world.writable || !world.data) throw new Error('world');
      if (
        life.status !== 'saved' ||
        before !== exportCompanion(life.value, prefs.transferSnapshot()) ||
        (personnel.text && !app.isSameContent(personnel.stamp))
      )
        throw new Error('changed');
      const raw = createTransferBundle({
        ...(personnel.text ? { personnel: personnel.text } : {}),
        companion: before,
        journey: journeyText(world.data),
      });
      if (!raw) throw new Error('invalid');
      const body = locked ? await lockTransferBundle(raw, password) : raw;
      if (!body) {
        message = '암호(8글자 이상), 파일 크기 또는 브라우저 암호화 지원을 확인해 주세요.';
        return;
      }
      message = downloadText(
        body,
        locked ? 'hobong-transfer-v1-locked.json' : 'hobong-transfer-v1.json',
      )
        ? '통합 이동 파일 내려받기를 시작했어요. 기존 개별 복구 메뉴에서 꺼내 쓸 수 있어요.'
        : '내려받지 못했어요.';
      // Do not mark personnel backed up until a dedicated verified restore flow exists.
    } catch {
      message = '기록이 바뀌었거나 저장 상태를 확인하지 못했어요. 기존 파일을 보관해 주세요.';
    } finally {
      bundleBusy = false;
    }
  }

  async function loadBundle(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const attempt = ++bundleAttempt;
    const password = bundlePassword;
    bundlePassword = '';
    bundle = null;
    if (!file || file.size > 24_000_000) {
      message = '통합 이동 파일 크기를 확인해 주세요.';
      return;
    }
    try {
      const next = await openTransferBundle(await file.text(), password);
      if (attempt !== bundleAttempt) return;
      bundle = next;
      message = next
        ? '구획을 확인하고 필요한 파일만 꺼내세요.'
        : '암호가 틀렸거나 지원하지 않는 통합 파일이에요.';
    } catch {
      if (attempt === bundleAttempt) message = '파일을 읽지 못했어요.';
    }
  }

  function backupCompanion() {
    const raw = exportCompanion(data, prefs.transferSnapshot());
    message = downloadText(raw, 'hobong-companion.json')
      ? '동반자 패키지 내려받기를 시작했어요. 파일을 확인해 주세요.'
      : '내려받지 못했어요.';
  }

  async function loadCompanion(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const attempt = ++companionAttempt;
    companion = null;
    if (!file || file.size > 9_000_000) {
      message = '동반자 파일 크기를 확인해 주세요.';
      return;
    }
    try {
      const next = inspectCompanion(await file.text());
      if (attempt !== companionAttempt) return;
      companion = next;
      message = companion ? '가져올 기록을 확인해 주세요.' : '지원하지 않는 동반자 패키지예요.';
    } catch {
      if (attempt === companionAttempt) message = '파일을 읽지 못했어요.';
    }
  }

  function applyCompanion() {
    if (!companion) return;
    life.load();
    if (life.status !== 'saved') {
      message = '현재 생활 기록을 먼저 저장하거나 백업해 주세요.';
      return;
    }
    const currentPrefs = prefs.transferSnapshot();
    const merged = mergeCompanion(data, currentPrefs, companion);
    if (!merged) {
      message =
        '서로 다른 일터·둥지 기록이 있어 자동으로 합치지 않았어요. 두 파일을 보관해 주세요.';
      return;
    }
    if (!life.set(merged.life)) {
      message = '생활 기록을 적용하지 못했어요.';
      return;
    }
    if (life.status !== 'saved') {
      message = '생활 기록이 아직 저장되지 않았어요. 파일을 보관하고 다시 시도해 주세요.';
      return;
    }
    const accepted = prefs.applyTransfer(currentPrefs, merged.prefs);
    if (accepted && prefs.saveState === 'saved') {
      companion = null;
      message = '동반자 기록을 합쳤어요.';
    } else {
      message = '일부 기록이 아직 저장되지 않았어요. 원본 파일을 보관하고 다시 저장해 주세요.';
    }
  }

  async function restore(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const attempt = ++replacementAttempt;
    replacement = null;
    if (!file || file.size > 1_800_000) {
      message = '파일 크기를 확인해 주세요.';
      return;
    }
    try {
      const raw = await file.text();
      if (attempt !== replacementAttempt) return;
      if (!readLife(raw)) {
        message = '지원하지 않는 생활 기록이에요. 기존 기록을 유지했어요.';
        return;
      }
      life.load();
      if (life.status !== 'saved') {
        message = '현재 생활 기록을 먼저 저장하거나 백업해 주세요.';
        return;
      }
      replacementBase = JSON.stringify(life.value);
      replacement = raw;
    } catch {
      if (attempt === replacementAttempt) message = '파일을 읽지 못했어요.';
    }
  }

  function applyReplacement() {
    const next = replacement === null ? null : readLife(replacement);
    if (!next) return;
    life.load();
    if (life.status !== 'saved' || JSON.stringify(life.value) !== replacementBase) {
      replacement = null;
      message = '확인하는 사이 생활 기록이 바뀌었어요. 파일을 다시 골라 주세요.';
      return;
    }
    if (life.set(next) && life.status === 'saved') {
      replacement = null;
      message = '생활 기록을 불러왔어요.';
    } else {
      message = '생활 기록 저장을 확인하지 못했어요. 원본 파일을 보관해 주세요.';
    }
  }
</script>

{#snippet content()}
  <div class="stack wide life">
    <div class="scene" bind:this={sceneEl}>
      <PixelNestBackground
        room={data.room}
        decorations={data.decorations}
        placements={data.placements}
      />
      <div class="pet-pose" data-idle={idle}>
        <Sprite
          {look}
          scale={3}
          animate={false}
          pose={{ smile: reaction || (event?.smile ?? moment?.smile) }}
          label="나의 호봉이"
        />
      </div>
      <p class="note">{event?.line ?? moment?.line ?? '오늘도 함께해요!'}</p>
      {#if moment && !event}<p class="cap">현재 일과: {moment.activity}</p>{/if}
    </div>
    <div class="well stack">
      <h2 class="cap">오늘 호봉이와 무엇을 할까요?</h2>
      <p>
        오늘의 교감 {data.days.includes(clock.today) ? '완료' : '아직 안 했어요'} · 함께한 날 {data
          .days.length}일
      </p>
      <div class="btn-row wrap">
        <button type="button" class="btn" onclick={() => care('care', '따뜻한 마음을 나눴어요!')}>
          교감
        </button>
        <button type="button" class="btn" onclick={() => care('rest', '함께 쉬어 가요!')}>
          휴식
        </button>
        <button type="button" class="btn" onclick={() => care('learn', '함께 배웠어요!')}>
          학습
        </button>
        <button type="button" class="btn" onclick={() => care('play', '즐거운 추억이에요!')}>
          놀이
        </button>
        <button type="button" class="btn" onclick={() => (payrollOpen = true)}>
          개인별 보수명세
        </button>
        <button type="button" class="btn" onclick={() => (nesting = true)}>
          호봉이와 쉬어 가기
        </button>
        <button type="button" class="btn" onclick={() => (playing = true)}>미니게임</button>
        <button
          type="button"
          class="btn"
          onclick={(event) => {
            // 사파리는 누른 단추에 포커스를 주지 않는다. 월드 창을 닫으면 이 단추로 돌아오게 먼저 잡는다
            event.currentTarget.focus({ preventScroll: true });
            worldLaunch.show(baseLook);
          }}
        >
          호봉월드 입장
        </button>
      </div>

      <p class="cap muted">하루 한 번만 성장해요. 급여·인사 계산에는 영향을 주지 않아요.</p>
    </div>
    <button type="button" class="btn small" onclick={() => (tutorialOpen = true)}>
      {prefs.value.tutorial ? '사용 안내 다시 보기' : '첫 사용 안내 시작'}
    </button>
    <div class="row wrap">
      <span class="tag blue">생활의 깃 · {data.days.length}일</span>
      <span>{commonLook.form.name}</span>
      {#if careerLook}
        <button type="button" class="btn small" onclick={() => (showCareer = !showCareer)}>
          {showCareer ? '생활 모습 보기' : '기존 공직 모습 보기'}
        </button>
      {/if}
    </div>
    <p class="cap">교감한 날마다 한 칸씩 성장해요. 1·7·30·60일에 새로운 모습이 열려요.</p>
    <PlayStylePanel />
    <LifeAlbumPanel
      civil={careerLook
        ? {
            hireDate: view.profile.hireDate,
            rankDate: view.profile.rankDate,
            retirementDate: view.retireDate,
            leaves: view.data.leave.records,
          }
        : undefined}
    />
    <details class="stack">
      <summary>추억으로 자라는 성격</summary>
      <p>현재 성격: {PERSONALITY_NAMES[personality]}</p>
      <p>
        {discovered
          ? '함께한 추억에서 발견한 성향: ' + PERSONALITY_NAMES[discovered]
          : '아직 뚜렷한 성향이 없어요. 천천히 추억을 모아요.'}
      </p>
      <label class="row">
        <input
          type="checkbox"
          checked={prefs.value.nest?.followMemory === true}
          onchange={(event) =>
            prefs.changeNest({ kind: 'followMemory', value: event.currentTarget.checked })}
        />
        추억에 맞춰 성격과 자율 행동 바꾸기
      </label>
      <p class="cap muted">
        최근 기록한 최대 30일의 교감에서 성향을 찾아요. 최소 3일의 추억이 필요하고 동률이면 직접
        고른 성격을 유지해요. 쉬어도 추억은 줄지 않아요.
      </p>
    </details>
    {#if data.current && !editing && data.current.role !== 'civil'}
      <WorkOverview work={data.current} today={clock.today} />
      <fieldset class="stack">
        <legend>나의 경력 기록</legend>
        <p>확인된 근무기간 합계: {career.days === null ? '미확인' : career.days + '일'}</p>
        {#if career.unknown}
          <p>기간 미확인 기록: {career.unknown}건</p>
        {/if}
        <p class="cap muted">
          중복되는 날짜는 한 번만 세고 미래 날짜와 휴식 기록은 제외해요. 이전 일터의 종료일이 없으면
          추정하지 않아요. 법정 계속근로기간이나 인정 경력은 아니에요.
        </p>
      </fieldset>
    {/if}
    <div class="btn-row wrap" aria-label="생활 공간 꾸미기">
      {#each ROOMS as room (room)}
        <button
          type="button"
          class="btn small"
          aria-pressed={data.room === room}
          onclick={() => life.set({ ...data, room })}
        >
          {ROOM_NAMES[room]}
        </button>
      {/each}
    </div>
    <details>
      <summary>추억 장식과 생활 도감</summary>
      <p class="cap muted">
        교감 1·7·30·60일에 장식을 얻어요. 직업과 무관하며 쉬어도 사라지지 않아요.
      </p>
      <div class="btn-row wrap">
        {#each DECORATIONS as item (item)}
          <button
            type="button"
            class="btn small"
            disabled={!unlockedDecorations(data.days.length).includes(item)}
            aria-pressed={data.decorations.includes(item)}
            onclick={() =>
              life.set({
                ...data,
                decorations: data.decorations.includes(item)
                  ? data.decorations.filter((id) => id !== item)
                  : [...data.decorations, item],
              })}
          >
            {DECORATION_NAMES[item]}
          </button>
        {/each}
      </div>
      <label class="stack">
        배치할 장식
        <select class="input" bind:value={selectedDecoration}>
          <option value={null}>장식 선택</option>
          {#each data.decorations as item (item)}
            <option value={item}>{DECORATION_NAMES[item]}</option>
          {/each}
        </select>
      </label>
      {#if selectedDecoration && data.decorations.includes(selectedDecoration)}
        <p class="cap">
          배치 위치: {placementOf(data, selectedDecoration).x}, {placementOf(
            data,
            selectedDecoration,
          ).y}
        </p>
        <div class="btn-row wrap">
          {#each [{ label: '왼쪽', dx: -4, dy: 0 }, { label: '오른쪽', dx: 4, dy: 0 }, { label: '위', dx: 0, dy: -4 }, { label: '아래', dx: 0, dy: 4 }] as direction (direction.label)}
            <button
              type="button"
              class="btn small"
              onclick={() => {
                if (selectedDecoration)
                  life.set(moveDecoration(data, selectedDecoration, direction.dx, direction.dy));
              }}
            >
              {direction.label} · 이동
            </button>
          {/each}
        </div>
      {/if}
      <p class="cap">최근 함께한 추억 (최대 14일 표시)</p>
      {#each data.memories.slice(-14).reverse() as memory (memory.day)}
        <p>{memory.day} · {memoryLabels[memory.action]}</p>
      {/each}
    </details>
    {#if life.status !== 'saved'}
      <div class="note warn stack">
        <p>
          {life.status === 'blocked'
            ? '지원하지 않는 저장본이에요. 덮어쓰지 않아요.'
            : life.status === 'conflict'
              ? '다른 탭의 기록과 달라 저장하지 않았어요. 현재 탭의 기록을 내려받아 주세요.'
              : '이 탭에만 남아 있어요. 닫기 전에 저장하거나 내려받아 주세요.'}
        </p>
        <button type="button" class="btn small" onclick={() => life.retry()}>
          생활 기록 다시 저장
        </button>
      </div>
    {/if}
    {#if editing}
      <fieldset class="stack">
        <legend>나의 일터 만들기 · {step + 1}/3</legend>
        {#if firstMeeting}
          <div class="stack center">
            <EggStage bind:this={meetingEgg} stage={step} scale={2} rows={30} />
            <p class="note" id="work-meeting-reply" role="status">
              {meetingLine || workMeeting(work.role, -1, false, false).line}
            </p>
          </div>
        {/if}
        {#if step === 0}
          <label class="stack">
            직업
            <select bind:value={work.role} class="input" aria-label="직업">
              {#each ROLES as role (role)}
                <option value={role}>{ROLE_NAMES[role]}</option>
              {/each}
            </select>
          </label>
          <p class="cap muted">
            직업은 나를 소개하는 기록이에요. 임기제 공무원은 공무원으로, 기간제 근로계약은
            기간제근로자로 선택할 수 있어요. 실제 계약과 지급 조건은 별도로 넣어요.
          </p>
          {#if work.role === 'worker'}
            <p class="note">기관의 임금표·근로계약에 맞춰 급여와 휴가를 직접 기록해요.</p>
          {:else if work.role === 'intern'}
            <p class="note">인턴 시작일과 종료일, 계약 급여와 확인된 휴가를 기록해요.</p>
          {/if}
          {#if work.role === 'civil'}
            <label class="stack">
              입직 경로
              <select bind:value={work.route} class="input" aria-label="입직 경로">
                {#each ROUTES as route (route)}
                  <option value={route}>{ROUTE_NAMES[route]}</option>
                {/each}
              </select>
            </label>
          {/if}
          <label class="stack">
            호칭 <input class="input" bind:value={work.title} maxlength="40" />
          </label>
          {#if work.role === 'civil'}
            <label class="stack">
              분류 범위 (사용자 기록)
              <select
                class="input"
                bind:value={work.scope}
                aria-label="분류 범위"
                onchange={() => (work.catalogNote = '')}
              >
                {#each SCOPES as scope (scope)}
                  <option value={scope}>{scope}</option>
                {/each}
              </select>
            </label>
            <label class="stack">
              채용연도·시험·모집단위 (직접 기록)
              <input class="input" bind:value={work.recruitment} maxlength="100" />
            </label>
          {/if}
          <label class="stack">
            기관 유형·일터 별명 (선택)
            <input class="input" bind:value={work.agency} maxlength="80" />
          </label>
          <label class="stack">
            임용·계약 형태 (직접 기록)
            <input class="input" bind:value={work.arrangement} maxlength="80" />
          </label>
          <label class="stack">
            직렬·직류·담당 직무 (직접 기록)
            <input
              class="input"
              bind:value={work.field}
              maxlength="80"
              oninput={() => (work.catalogNote = '')}
            />
          </label>
          {#if work.role === 'civil'}
            <RecruitmentPicker
              onchoose={(label, police) => {
                work.recruitment = label;
                if (police) work.route = 'policeGeneral';
                else if (work.route === 'policeGeneral') work.route = 'unknown';
              }}
            />
            <LifeCatalogPicker
              scope={work.scope}
              onchoose={(field, note) => {
                work.field = field;
                work.catalogNote = note;
              }}
            />
            {#if work.catalogNote}<p class="cap muted">{work.catalogNote}</p>{/if}
          {/if}
        {:else if step === 1}
          <label class="stack">
            시작일 <input class="input" type="date" bind:value={work.start} />
          </label>
          <label class="stack">
            종료일 <input class="input" type="date" bind:value={work.end} />
          </label>
          <label class="stack">
            출근 <input class="input" type="time" bind:value={work.workStart} />
          </label>
          <label class="stack">
            퇴근 <input class="input" type="time" bind:value={work.workEnd} />
          </label>
          <label class="stack">
            휴게시간 (분)
            <input class="input" type="number" min="0" max="1440" bind:value={work.rest} />
          </label>
          <label class="stack">
            근무요일·교대 주기 (직접 기록)
            <input class="input" bind:value={work.schedule} maxlength="100" />
          </label>
          <label class="stack">
            동일 일정의 주 근무일수 (선택)
            <input class="input" type="number" min="0" max="7" bind:value={work.weeklyDays} />
          </label>
          <p>
            주 근무시간 참고: {weeklyWorkMinutes(work) ?? '미확인'}{weeklyWorkMinutes(work) === null
              ? ''
              : '분'}
          </p>
          <p>순 근무시간: {minutes === null ? '미확인' : `${minutes}분`}</p>
          <p class="cap muted">
            퇴근이 출근보다 이르면 다음 날로 계산해요. 실제 근로시간의 판정은 아니에요.
          </p>
        {:else}
          <label class="stack">
            급여 단위
            <select class="input" bind:value={work.payUnit} aria-label="급여 단위">
              <option value="month">월급</option>
              <option value="hour">시급</option>
              <option value="day">일급</option>
              <option value="year">연봉</option>
            </select>
          </label>
          <label class="stack">
            실제 계약 급여 (원)
            <input class="input" type="number" min="0" max="1000000000" bind:value={work.pay} />
          </label>
          <label class="stack">
            급여일
            <input class="input" type="number" min="1" max="31" bind:value={work.payday} />
          </label>
          <label class="stack">
            초기 휴가 입력 방식
            <select class="input" aria-label="초기 휴가 입력 방식" bind:value={leaveMode}>
              <option value="balance">확인한 잔액 또는 건너뛰기</option>
              <option value="initial">총 부여 및 이미 사용한 휴가</option>
            </select>
          </label>
          {#if leaveMode === 'balance'}
            <label class="stack">
              확인한 휴가 잔액 (분)
              <input
                class="input"
                type="number"
                min="-10000000"
                max="10000000"
                bind:value={work.leave}
              />
            </label>
          {:else}
            <label class="stack">
              하루 휴가 기준 (분)
              <input class="input" type="number" min="1" max="1440" bind:value={dayMinutes} />
            </label>
            <label class="stack">
              총 부여 휴가 (일)
              <input class="input" type="number" min="0" step="any" bind:value={grantDays} />
            </label>
            <label class="stack">
              이미 사용한 휴가 (일)
              <input class="input" type="number" min="0" step="1" bind:value={usedDays} />
            </label>
            <label class="stack">
              추가 사용 시간 (분)
              <input class="input" type="number" min="0" step="1" bind:value={usedExtra} />
            </label>
            <p class="cap muted">
              기관에서 확인한 값만 넣어요. 확인일까지의 사용은 잔액에 포함하며 과거 날짜별 기록을
              만들지 않아요.
            </p>
          {/if}
          <label class="stack">
            휴가 잔액 확인일 (그날 종료 기준)
            <input class="input" type="date" bind:value={work.leaveAt} />
          </label>
          <fieldset class="stack">
            <legend>기관별 추가 조건</legend>
            {#each work.conditions as condition, i (i)}
              <label class="stack">
                조건명
                <input class="input" bind:value={condition.name} maxlength="40" />
              </label>
              <label class="stack">
                값·단위·적용 기준
                <input class="input" bind:value={condition.value} maxlength="100" />
              </label>
              <button
                type="button"
                class="btn small"
                onclick={() =>
                  (work.conditions = work.conditions.filter((_, index) => index !== i))}
              >
                이 조건 빼기
              </button>
            {/each}
            <button
              type="button"
              class="btn"
              disabled={work.conditions.length >= 20}
              onclick={() => (work.conditions = [...work.conditions, { name: '', value: '' }])}
            >
              수당·병가·특별휴가 등 조건 추가
            </button>
          </fieldset>
          <p class="cap muted">
            사용자 기록이에요. 법정 권리 또는 기존 공무원 연가를 변경하지 않아요.
          </p>
        {/if}
        <div class="btn-row wrap">
          {#if step > 0}
            <button
              type="button"
              class="btn"
              onclick={() => {
                step -= 1;
                meetingLine = '';
              }}
            >
              이전
            </button>
          {/if}
          {#if step < 2}
            <button type="button" class="btn primary" onclick={advanceMeeting}>
              다음·건너뛰기
            </button>
          {:else}
            <button type="button" class="btn primary" onclick={save}>기록 확인 및 적용</button>
          {/if}
          <button type="button" class="btn" onclick={() => (editing = false)}>취소</button>
        </div>
      </fieldset>
    {:else}
      <fieldset class="stack">
        <legend>현재 일터</legend>
        {#if data.current}
          <p>{ROLE_NAMES[data.current.role]} · {data.current.title || '호칭 미정'}</p>
          <p>{data.current.field || '직무 미확인'}</p>
          {#if data.current.catalogNote}<p class="cap muted">{data.current.catalogNote}</p>{/if}
          {#if data.current.role === 'civil'}
            <p>{ROUTE_NAMES[data.current.route]}</p>
          {/if}
          <p>{data.current.start || '시작일 미확인'} ~ {data.current.end || '종료일 미확인'}</p>
          <button
            type="button"
            class="btn small"
            aria-pressed={showDetails}
            onclick={() => (showDetails = !showDetails)}
          >
            {showDetails ? '근무조건 가리기' : '근무조건 보기'}
          </button>
          {#if showDetails}
            <p>
              {data.current.agency || '일터 미정'} · {data.current.arrangement || '형태 미확인'}
            </p>
            <p>{data.current.scope} · {data.current.recruitment || '모집 기록 미확인'}</p>
            <p>{data.current.schedule || '근무 주기 미확인'}</p>
            <p>
              {payUnitNames[data.current.payUnit]}: <Money value={data.current.pay} />
            </p>
            <LifeLedger work={data.current} onapply={applyLedger} />
            {#each data.current.conditions as condition, i (i)}
              <p>{condition.name}: {condition.value}</p>
            {/each}
          {/if}
        {:else}
          <p>아직 정하지 않았어요. 먼저 놀아도 좋아요.</p>
        {/if}
        <div class="btn-row wrap">
          <button type="button" class="btn primary" onclick={() => begin(false)}>
            근무조건 설정
          </button>
          <button type="button" class="btn" onclick={() => begin(true)}>새로운 일터</button>
        </div>
      </fieldset>
      {#if data.history.length}
        <details>
          <summary>이전 일터·조건 기록 ({data.history.length})</summary>
          {#each data.history as record, i (i)}
            <p>
              {ROLE_NAMES[record.role]} · {record.title || '호칭 미정'} · {record.start || '미확인'}
              · 급여·휴가 기록 {record.ledger.length}건
            </p>
          {/each}
        </details>
      {/if}
    {/if}
    <p role="status">{message}</p>
    <details>
      <summary>생활 기록 백업·관리</summary>
      <RecoveryArchivePanel />
      <details>
        <summary>개발자에게 요청 작성</summary>
        <RequestComposer />
      </details>
      <button type="button" class="btn" onclick={exportWidget}>위젯용 외형 파일 내보내기</button>
      <p class="cap muted">
        Windows 외형 위젯 시제품용이에요. 연결·자동 동기화는 아직 지원하지 않아요.
      </p>
      <p class="cap muted">
        동반자 패키지는 생활·둥지·알·도감·미니게임 기록을 포함해요. 공무원 인사정보·기존 외형은 기존
        임용정보 패키지로 별도 보관해 주세요. 암호화되지 않으니 안전하게 보관해 주세요.
      </p>
      <details>
        <summary>통합 이동 파일 (시험 기능)</summary>
        <p class="cap muted">
          임용정보(있는 경우), 동반자, 월드 여정을 한 파일에 담아요. 일괄 덮어쓰지 않아요. 꺼낸
          구획은 암호화되지 않으니 안전하게 보관하고 기존 복구 메뉴에서 각각 확인해 적용하세요.
        </p>
        <label class="stack">
          통합 파일 암호
          <input type="password" autocomplete="off" bind:value={bundlePassword} />
        </label>
        <p class="cap muted">
          암호 파일은 8글자 이상, 평문 2Mi 글자 이하에서 지원해요. 열기 전에 암호를 입력하세요.
        </p>
        <button
          type="button"
          class="btn"
          disabled={bundleBusy || bundlePassword.length < 8}
          onclick={() => backupBundle(true)}
        >
          암호화 통합 파일 내려받기
        </button>
        <button type="button" class="btn" disabled={bundleBusy} onclick={() => backupBundle(false)}>
          암호 없이 통합 이동 파일 내려받기
        </button>
        <label class="stack">
          통합 이동 파일 열기 <input type="file" accept=".json" onchange={loadBundle} />
        </label>
        {#if bundle}
          {#if bundle.personnel}
            <button
              type="button"
              class="btn"
              onclick={() =>
                bundle?.personnel && downloadText(bundle.personnel, 'hobong-package.json')}
            >
              임용정보 파일 꺼내기
            </button>
          {/if}
          <button
            type="button"
            class="btn"
            onclick={() => bundle && downloadText(bundle.companion, 'hobong-companion.json')}
          >
            동반자 파일 꺼내기
          </button>
          <button
            type="button"
            class="btn"
            onclick={() => bundle && downloadText(bundle.journey, 'hobong-journey-v1.json')}
          >
            월드 여정 파일 꺼내기
          </button>
          <button type="button" class="btn" onclick={() => (bundle = null)}>닫기</button>
        {/if}
      </details>
      <button type="button" class="btn" onclick={backupCompanion}>동반자 패키지 내려받기</button>
      <label class="stack">
        동반자 패키지 불러오기 <input type="file" accept=".json" onchange={loadCompanion} />
      </label>
      {#if companion}
        <p>
          교감 {companion.life.days.length}일 · 이전 일터 {companion.life.history.length}건 · 둥지
          도감 {companion.prefs.nest?.collection.length ?? 0}개
        </p>
        <button type="button" class="btn" onclick={applyCompanion}>동반자 기록 합치기</button>
        <button type="button" class="btn" onclick={() => (companion = null)}>취소</button>
      {/if}
      <p class="cap muted">
        이 기록은 임용정보 패키지와 별도예요. 급여 등 입력한 값이 포함된 로컬 파일이에요.
      </p>
      <div class="btn-row wrap">
        <button
          type="button"
          class="btn"
          onclick={() => {
            message = downloadText(JSON.stringify(data), 'hobong-life.json')
              ? '생활 기록을 내려받았어요.'
              : '내려받지 못했어요.';
          }}
        >
          생활 기록 내려받기
        </button>
      </div>
      <label class="stack">
        생활 기록 불러오기 <input type="file" accept=".json" onchange={restore} />
      </label>
      {#if replacement !== null}
        <p class="note warn">현재 생활 기록을 대체해요. 먼저 백업해 주세요.</p>
        <button type="button" class="btn" onclick={applyReplacement}> 확인 후 불러오기 </button>
        <button type="button" class="btn" onclick={() => (replacement = null)}>
          불러오기 취소
        </button>
      {/if}
      <button type="button" class="btn" onclick={() => (erase = !erase)}>생활 기록 삭제</button>
      {#if erase}
        <p class="note warn">생활 성장과 일터 기록만 지워요. 임용정보와 둥지는 유지해요.</p>
        <button
          type="button"
          class="btn"
          onclick={() => {
            if (life.set(emptyLife())) erase = false;
          }}
        >
          생활 기록 삭제 확인
        </button>
      {/if}
    </details>
  </div>
{/snippet}

{#if standalone}
  <main class="life-home" aria-labelledby="life-home-title">
    <section class="win life-shell">
      <header class="win-title">
        <h1 id="life-home-title" tabindex="-1" bind:this={homeHeading}>호봉이와 나의 생활</h1>
        {@render contact?.()}
      </header>
      <div class="win-body stack wide">
        <div class="row wrap">
          <button type="button" class="btn small" onclick={onclose}>시작 화면으로</button>
          <span class="cap">
            {ROLE_NAMES[data.current?.role ?? initialRole ?? 'other']} 생활 홈
          </span>
        </div>
        {@render content()}
      </div>
    </section>
  </main>
{:else}
  <Modal title="호봉이와 나의 생활" icon="icon-heart" {onclose} wide>
    {@render content()}
  </Modal>
{/if}
{#if tutorialOpen}
  <TutorialDialog living onclose={() => (tutorialOpen = false)} />
{/if}
{#if payrollOpen}
  <PayrollDialog onclose={() => (payrollOpen = false)} />
{/if}
{#if nesting}
  <NestDialog {look} {personality} onclose={() => (nesting = false)} />
{/if}
{#if playing}
  <GameDialog {look} onclose={() => (playing = false)} />
{/if}

<style>
  .life-home {
    width: min(780px, 100%);
    margin: 0 auto;
    padding: calc(12px + var(--safe-t)) calc(12px + var(--safe-r)) calc(12px + var(--safe-b))
      calc(12px + var(--safe-l));
  }
  .life-shell {
    min-width: 0;
  }
  .life {
    min-width: 0;
  }
  .scene {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    display: grid;
    justify-items: center;
    padding: 12px;
    background: var(--stage);
    box-shadow: var(--frame);
  }
  .pet-pose[data-idle='hop'] {
    animation: life-hop 2s steps(2, end);
  }
  .pet-pose[data-idle='peek'] {
    animation: life-peek 2s steps(2, end);
  }
  .pet-pose[data-idle='sway'] {
    animation: life-peek 2s steps(3, end);
  }
  :global(html[data-motion='reduced']) .pet-pose {
    animation: none;
  }
  @media (prefers-reduced-motion: reduce) {
    .pet-pose {
      animation: none;
    }
  }
  @keyframes life-hop {
    0%,
    100% {
      transform: none;
    }
    50% {
      transform: translateY(-6px);
    }
  }
  @keyframes life-peek {
    0%,
    100% {
      transform: none;
    }
    50% {
      transform: translateX(3px);
    }
  }
  fieldset {
    min-width: 0;
    border: 1px solid var(--ink-2);
    padding: 8px;
  }
  input,
  select {
    min-width: 0;
    width: 100%;
  }
</style>
