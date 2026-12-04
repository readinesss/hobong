<script lang="ts">
  /**
   * 쉬어 가기 미니게임 '호봉이 결재 받기'(#55). 홈 상태창의 [쉬어 가기]에서 연다.
   *
   * - 규칙은 lib/game/catch.ts(순수·시드 고정), 그리기는 lib/game/render.ts. 여기서는 키·터치·루프·낭독만 잇는다.
   * - 루프는 연출 공통 루프(fx/core.ts wake)에 올린다. 놀이 중이거나 덧그림이 남아 있을 때만 돌고, 멈추면 내려온다.
   * - 키: ←/→·A/D 이동, Space 도장 쾅, Esc·P 멈춤(멈춘 뒤 Esc 는 창 닫기), Enter 시작·다시 하기.
   *   터치: 아래 ◀·▶ 단추를 누르고 있거나 놀이판을 끌면 따라간다. [쾅]·[멈춤] 단추.
   * - 탭을 가리면 멈춘다. 창을 닫으면 판은 버린다(최고 점수만 이 기기에 남는다, prefs.gameBest).
   * - 낭독(role=status)은 시작·부딪힘·막판·쾅·멈춤·끝에만. 매 프레임 읽지 않는다.
   * - 소리·진동은 신호(emitCue)로만 낸다 — 소리는 기본 꺼짐, 진동은 움직임 줄이기에서 울리지 않는다.
   */
  import { onMount, tick } from 'svelte';
  import { prefs } from '../../lib/app/prefs.svelte.ts';
  import { clock } from '../../lib/app/clock.svelte.ts';
  import { life } from '../../lib/app/life.svelte.ts';
  import { bond } from '../../lib/character/life.ts';
  import { companionHobby, HOBBY_NAMES } from '../../lib/character/life-album.ts';
  import { theme } from '../../lib/app/theme.svelte.ts';
  import type { Look } from '../../lib/character/look.ts';
  import { env, sleep, wake, type Job } from '../../lib/fx/core.ts';
  import { emitCue } from '../../lib/fx/cues.ts';
  import {
    advance,
    FIELD_H,
    FIELD_W,
    HEARTS,
    multiplier,
    newGame,
    STAMP_MAX,
    timeLeft,
    type GameEvent,
    type GameState,
  } from '../../lib/game/catch.ts';
  import {
    endAnnouncement,
    endLine,
    GAME_HOWTO,
    GAME_KEYS,
    GAME_TITLE,
    SAY,
    type EndSummary,
  } from '../../lib/game/copy.ts';
  import {
    drawScene,
    fxFromEvents,
    makeField,
    newFx,
    present,
    stepFx,
  } from '../../lib/game/render.ts';
  import { loadScores, saveScore } from '../../lib/game/records.ts';
  import CompanionGames from './CompanionGames.svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import Modal from '../../lib/ui/Modal.svelte';

  interface Props {
    look: Look;
    onclose: () => void;
  }

  let { look, onclose }: Props = $props();

  type Phase = 'ready' | 'play' | 'paused' | 'over';
  let phase = $state<Phase>('ready');
  let alternative = $state<'memory' | 'sorting' | null>(null);
  let personalScores = $state(loadScores());
  let recordNotice = $state('');
  let hud = $state({
    score: 0,
    combo: 0,
    hearts: HEARTS,
    stamps: 0,
    secs: 45,
    rush: false,
    /** 호봉이 자리(그림 픽셀, 정수). 놀이판의 data-x — 시험이 움직임을 확인한다 */
    x: FIELD_W / 2,
  });
  let result = $state<(EndSummary & { line: string }) | null>(null);
  let best = $state(prefs.gameBest);
  let say = $state('');
  let memoryNotice = $state('');
  const hobby = $derived(companionHobby(life.value, clock.today).hobby);

  let canvas = $state<HTMLCanvasElement>();
  let stageEl = $state<HTMLDivElement>();
  let field: HTMLCanvasElement | null = null;
  // 판과 입력은 반응형일 필요가 없다(화면 글자는 hud 로 옮겨 적는다)
  let game: GameState | null = null;
  let fx = newFx();
  let screenNow = 0;
  const held = { left: false, right: false, touchLeft: false, touchRight: false };
  let dragX: number | null = null;
  let dragId: number | null = null;
  let pendingBlast = false;

  /** 창 폭·높이에 들어가는 가장 큰 정수배(1~4). 360px 폭은 2배(288px), 넓은 화면은 3배 */
  function fit(): { scale: number; wide: boolean } {
    if (typeof window === 'undefined') return { scale: 2, wide: false };
    const wide = window.innerWidth >= 700;
    const roomW = Math.min(wide ? 640 : 420, window.innerWidth - 24) - 36;
    const roomH = window.innerHeight - 300;
    return {
      scale: Math.max(1, Math.min(4, Math.floor(roomW / FIELD_W), Math.floor(roomH / FIELD_H))),
      wide,
    };
  }
  const first = fit();
  let scale = $state(first.scale);
  let wide = $state(first.wide);
  let dpr = $state(typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1);
  const devicePixels = $derived(Math.max(1, Math.round(scale * dpr)));
  const cssW = $derived((FIELD_W * devicePixels) / dpr);
  const cssH = $derived((FIELD_H * devicePixels) / dpr);
  const mult = $derived(multiplier(hud.combo));

  function draw(): void {
    if (!canvas || !field) return;
    const w = FIELD_W * devicePixels;
    const h = FIELD_H * devicePixels;
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = field.getContext('2d');
    if (!ctx) return;
    drawScene(ctx, {
      state: game,
      look,
      dark: theme.dark,
      reduced: env.reduced,
      now: screenNow,
      fx,
    });
    present(canvas, field);
  }

  function syncHud(): void {
    if (!game) return;
    hud.score = game.score;
    hud.combo = game.combo;
    hud.hearts = game.hearts;
    hud.stamps = game.stamps;
    hud.secs = Math.ceil(timeLeft(game) / 1000);
    hud.rush = game.rush;
    hud.x = Math.round(game.x);
  }

  /** 한 걸음에 생긴 일 → 덧그림·신호·낭독. 신호는 가장 큰 것 하나만 */
  function handle(events: GameEvent[]): void {
    if (events.length === 0) return;
    fxFromEvents(fx, events, env.reduced);
    const hit = events.find((e) => e.type === 'hit');
    const star = events.some((e) => e.type === 'catch' && e.kind === 'star');
    const caught = events.filter((e) => e.type === 'catch');
    if (hit && hit.type === 'hit') {
      emitCue('game-hit', { hearts: hit.hearts });
      if (hit.hearts > 0) say = SAY.hit(hit.hearts);
    } else if (star) emitCue('game-star');
    else if (caught.length > 0) {
      const last = caught[caught.length - 1];
      emitCue('game-catch', { combo: last && last.type === 'catch' ? last.combo : 1 });
    }
    for (const e of events) {
      if (e.type === 'blast') {
        emitCue('game-blast', { cleared: e.cleared });
        say = SAY.blast(e.cleared);
      } else if (e.type === 'rush') say = SAY.rush;
      else if (e.type === 'end') finish();
    }
  }

  const job: Job = (now, dt) => {
    screenNow = now;
    let playing = false;
    if (game && phase === 'play') {
      const t0 = game.t;
      const events = advance(
        game,
        {
          left: held.left || held.touchLeft,
          right: held.right || held.touchRight,
          target: dragX,
          blast: pendingBlast,
        },
        dt,
      );
      if (game.t !== t0) pendingBlast = false;
      syncHud();
      handle(events);
      playing = phase === 'play';
    }
    const busy = stepFx(fx, dt);
    draw();
    return playing || busy;
  };

  function releaseAll(): void {
    held.left = held.right = held.touchLeft = held.touchRight = false;
    dragX = null;
    dragId = null;
    pendingBlast = false;
  }

  async function focusSoon(selector: string): Promise<void> {
    await tick();
    const el = stageEl?.closest('[role="dialog"]')?.querySelector<HTMLElement>(selector);
    el?.focus({ preventScroll: true });
  }

  function start(): void {
    // 판마다 다른 시드(시계 기준). 시험에서는 고정한 시계라 늘 같은 판이 된다
    game = newGame(Date.now() % 2147483647);
    fx = newFx();
    result = null;
    memoryNotice = '';
    releaseAll();
    syncHud();
    phase = 'play';
    say = SAY.start;
    wake(job);
    void focusSoon('.stage');
  }

  function pause(): void {
    if (phase !== 'play') return;
    phase = 'paused';
    releaseAll();
    say = SAY.paused(game?.score ?? 0);
    draw();
    void focusSoon('#game-resume');
  }

  function resume(): void {
    if (phase !== 'paused') return;
    phase = 'play';
    say = SAY.resumed;
    wake(job);
    void focusSoon('.stage');
  }

  function rememberPlay(): void {
    if (phase !== 'over') return;
    life.load();
    if (life.status !== 'saved') {
      memoryNotice = '생활 기록의 저장 상태를 먼저 확인해 주세요.';
      return;
    }
    const before = life.value;
    if (before.days.includes(clock.today)) {
      memoryNotice = '오늘의 교감은 이미 기록했어요. 점수와 상관없이 함께 놀아 즐거웠어요!';
      return;
    }
    const next = bond(before, clock.today, 'play');
    if (next === before || !life.set(next) || life.status !== 'saved') {
      memoryNotice = '추억을 저장하지 못했어요. 생활 기록에서 저장 상태를 확인해 주세요.';
      return;
    }
    memoryNotice = '오늘 함께 놀았던 추억을 인생 앨범에 남겼어요!';
  }

  function finish(): void {
    if (!game) return;
    const newBest = prefs.recordGame(game.score);
    best = prefs.gameBest;
    const local = saveScore('catch', game.score);
    personalScores = local.scores;
    recordNotice = local.saved
      ? local.previous === null
        ? '첫 개인 기록이에요.'
        : '이전 최고 ' + local.previous + '점과 비교해요.'
      : '이번 개인 기록을 저장하지 못했어요.';
    const summary: EndSummary = {
      score: game.score,
      stars: game.stars,
      bestCombo: game.bestCombo,
      bonus: game.bonus,
      reason: game.end ?? 'time',
      newBest,
    };
    result = { ...summary, line: endLine(summary) };
    phase = 'over';
    releaseAll();
    syncHud();
    say = endAnnouncement(summary);
    emitCue('game-end', { best: newBest });
    void focusSoon('#game-retry');
  }

  const LEFT = new Set(['ArrowLeft', 'a', 'A', 'ㅁ']);
  const RIGHT = new Set(['ArrowRight', 'd', 'D', 'ㅇ']);

  /** 창 전체의 키(창이 열려 있는 동안만, 대화상자보다 먼저 듣는다: 놀이 중 Esc 는 닫기가 아니라 멈춤) */
  function onkeydown(e: KeyboardEvent): void {
    if (alternative || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key;
    if (phase === 'play') {
      if (LEFT.has(k)) held.left = true;
      else if (RIGHT.has(k)) held.right = true;
      else if (k === ' ' || k === 'Spacebar') {
        if (!e.repeat) pendingBlast = true;
      } else if (k === 'Escape' || k === 'p' || k === 'P' || k === 'ㅔ') {
        e.stopPropagation();
        pause();
      } else if (k === 'Enter') {
        // 놀이 중 Enter 는 아무 일도 없다. 단, [멈춤] 같은 단추 위에서는 그 단추를 누른다
        if (e.target instanceof HTMLElement && e.target.closest('button')) return;
      } else return;
      e.preventDefault();
      return;
    }
    // 시작·다시 하기: 단추 위에서 누른 Enter 는 그 단추의 일(닫기 등)을 하게 둔다
    if ((phase === 'ready' || phase === 'over') && k === 'Enter') {
      const t = e.target;
      if (t instanceof HTMLElement && t.closest('button, a, input, select, textarea')) return;
      e.preventDefault();
      start();
    }
  }

  function onkeyup(e: KeyboardEvent): void {
    if (LEFT.has(e.key)) held.left = false;
    if (RIGHT.has(e.key)) held.right = false;
  }

  /** 놀이판 위 점(뷰포트 px) → 그림 픽셀 x */
  function fieldX(clientX: number): number | null {
    const r = canvas?.getBoundingClientRect();
    if (!r || r.width === 0) return null;
    return ((clientX - r.left) / r.width) * FIELD_W;
  }

  function dragStart(e: PointerEvent): void {
    if (phase !== 'play') return;
    dragId = e.pointerId;
    dragX = fieldX(e.clientX);
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // 잡지 못해도 따라가기는 된다
    }
    e.preventDefault();
  }
  function dragMove(e: PointerEvent): void {
    if (dragId !== e.pointerId || phase !== 'play') return;
    dragX = fieldX(e.clientX);
  }
  function dragEnd(e: PointerEvent): void {
    if (dragId !== e.pointerId) return;
    dragId = null;
    dragX = null;
  }

  /** ◀·▶ 단추: 누르고 있는 동안 걷는다. 키보드·낭독기로 누르면(click 만 온다) 한 걸음 */
  function holdSide(side: 'touchLeft' | 'touchRight', on: boolean, e?: PointerEvent): void {
    held[side] = on && phase === 'play';
    if (on && e) {
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // 손가락이 단추 밖으로 나가면 pointerleave 가 멈춘다
      }
    }
  }
  function nudge(e: MouseEvent, dir: -1 | 1): void {
    if (e.detail !== 0 || !game || phase !== 'play') return;
    dragX = Math.max(0, Math.min(FIELD_W, game.x + dir * 18));
    setTimeout(() => {
      if (dragId === null) dragX = null;
    }, 200);
  }

  onMount(() => {
    life.load();
    field = makeField();
    const ctl = new AbortController();
    const { signal } = ctl;
    window.addEventListener('keydown', onkeydown, { capture: true, signal });
    window.addEventListener('keyup', onkeyup, { capture: true, signal });
    window.addEventListener('blur', () => releaseAll(), { signal });
    document.addEventListener(
      'visibilitychange',
      () => {
        if (document.hidden) pause();
      },
      { signal },
    );
    window.addEventListener(
      'resize',
      () => {
        const next = fit();
        scale = next.scale;
        wide = next.wide;
        dpr = window.devicePixelRatio || 1;
      },
      { signal },
    );
    draw();
    return () => {
      ctl.abort();
      sleep(job);
      game = null;
    };
  });

  // 크기·밝기·모습이 바뀌면(멈춰 있을 때도) 한 장 다시 그린다
  $effect(() => {
    void devicePixels;
    void theme.dark;
    void look;
    void canvas;
    draw();
  });
</script>

<Modal title={GAME_TITLE} icon="icon-coffee" {wide} {onclose}>
  {#if alternative}
    <CompanionGames
      mode={alternative}
      onback={() => {
        alternative = null;
        void tick().then(draw);
      }}
    />
  {:else}
    <div class="game" data-fx-off>
      <p class="sr-only" role="status" aria-live="polite" id="game-say">{say}</p>
      <div class="hud" class:rush={hud.rush}>
        <span class="score" id="game-score"><strong class="num">{hud.score}</strong>점</span>
        <span class="combo num" aria-label="연속 {hud.combo}개, 배수 {mult}">
          연속 {hud.combo}{#if mult > 1}<b class="mult">×{mult}</b>{/if}
        </span>
        <span class="time num" id="game-time" aria-label="남은 시간 {hud.secs}초">
          <Icon name="icon-hourglass" />{hud.secs}초
        </span>
        <span class="hearts" role="img" aria-label="하트 {hud.hearts}개 / {HEARTS}개">
          {#each { length: HEARTS } as _, i (i)}
            <span class="heart" class:off={i >= hud.hearts}><Icon name="icon-heart" /></span>
          {/each}
        </span>
      </div>

      <div
        class="stage"
        bind:this={stageEl}
        tabindex="-1"
        role="group"
        aria-label="놀이판. {GAME_KEYS}"
        data-phase={phase}
        data-x={hud.x}
        style="width:{cssW}px;height:{cssH}px"
      >
        <canvas
          bind:this={canvas}
          style="width:{cssW}px;height:{cssH}px"
          aria-hidden="true"
          onpointerdown={dragStart}
          onpointermove={dragMove}
          onpointerup={dragEnd}
          onpointercancel={dragEnd}
        ></canvas>

        {#if phase === 'ready'}
          <div class="card" id="game-intro">
            <p class="lead">결재함이 열렸어요!</p>
            <ul class="howto">
              {#each GAME_HOWTO as line (line)}<li>{line}</li>{/each}
            </ul>
            {#if best > 0}<p class="cap">
                이 기기 최고 기록 <strong class="num">{best}</strong>점
              </p>{/if}
            <button
              type="button"
              class="btn primary"
              id="game-start"
              onclick={start}
              data-autofocus
            >
              시작하기
            </button>
          </div>
        {:else if phase === 'paused'}
          <div class="card" id="game-paused">
            <p class="lead">잠깐 쉬는 중</p>
            <p class="cap">지금 {hud.score}점 · 남은 시간 {hud.secs}초</p>
            <div class="btn-row">
              <button type="button" class="btn primary" id="game-resume" onclick={resume}>
                이어 하기
              </button>
              <button type="button" class="btn" onclick={onclose}>그만하기</button>
            </div>
          </div>
        {:else if phase === 'over' && result}
          <div class="card" id="game-over">
            <p class="lead">{result.reason === 'time' ? '칼퇴 시간이에요!' : '오늘은 여기까지!'}</p>
            <p class="final"><strong class="num" id="game-final">{result.score}</strong>점</p>
            <ul class="stats">
              <li>
                <Icon name="icon-star" /> 승급 별 <strong class="num">{result.stars}</strong>개
              </li>
              <li>최고 연속 <strong class="num">{result.bestCombo}</strong>개</li>
              {#if result.bonus > 0}<li>
                  칼퇴 보너스 <strong class="num">+{result.bonus}</strong>점
                </li>{/if}
              <li>
                {#if result.newBest}<span class="tag gold">새 기록</span>{:else}최고 기록 <strong
                    class="num"
                  >
                    {best}
                  </strong>점{/if}
              </li>
            </ul>
            <p class="bubble" id="game-line">{result.line}</p>
            {#if hobby}
              <p class="cap">호봉이가 요즘 좋아하는 것: {HOBBY_NAMES[hobby]}</p>
            {/if}
            <button type="button" class="btn small" onclick={rememberPlay}>
              오늘의 놀이 추억 남기기
            </button>
            {#if memoryNotice}<p class="cap" role="status">{memoryNotice}</p>{/if}
            <p class="cap muted">점수나 승패와 무관해요. 하루 한 번의 교감만 기록해요.</p>
            <div class="btn-row">
              <button type="button" class="btn primary" id="game-retry" onclick={start}>
                다시 하기
              </button>
              <button type="button" class="btn" onclick={onclose}>닫기</button>
            </div>
          </div>
        {/if}
      </div>

      <!-- 놀이 중에만 단추가 있다(멈춤·끝 카드의 단추와 포커스 순서가 섞이지 않게). 자리는 늘 같은 높이로 둔다 -->
      <div class="pad">
        {#if phase === 'play'}
          <button
            type="button"
            class="btn side"
            tabindex="-1"
            aria-label="왼쪽으로"
            data-fx-quiet
            onpointerdown={(e) => holdSide('touchLeft', true, e)}
            onpointerup={() => holdSide('touchLeft', false)}
            onpointercancel={() => holdSide('touchLeft', false)}
            onlostpointercapture={() => holdSide('touchLeft', false)}
            oncontextmenu={(e) => e.preventDefault()}
            onclick={(e) => nudge(e, -1)}
          >
            <Icon name="icon-chevron-left" scale={2} />
          </button>
          <button
            type="button"
            class="btn blast"
            id="game-blast"
            data-fx-quiet
            disabled={hud.stamps === 0}
            aria-label="도장 쾅, {hud.stamps}개 / {STAMP_MAX}개"
            onclick={() => (pendingBlast = true)}
          >
            <Icon name="icon-stamp" /> 쾅 <span class="num">{hud.stamps}/{STAMP_MAX}</span>
          </button>
          <button type="button" class="btn pause" id="game-pause" onclick={pause} aria-label="멈춤">
            Ⅱ
          </button>
          <button
            type="button"
            class="btn side"
            tabindex="-1"
            aria-label="오른쪽으로"
            data-fx-quiet
            onpointerdown={(e) => holdSide('touchRight', true, e)}
            onpointerup={() => holdSide('touchRight', false)}
            onpointercancel={() => holdSide('touchRight', false)}
            onlostpointercapture={() => holdSide('touchRight', false)}
            oncontextmenu={(e) => e.preventDefault()}
            onclick={(e) => nudge(e, 1)}
          >
            <Icon name="icon-chevron-right" scale={2} />
          </button>
        {/if}
      </div>
      <p class="cap muted keys">{GAME_KEYS}. 점수는 놀이 점수예요(봉급·연가와 관계없어요).</p>
      {#if phase === 'ready' || phase === 'over'}
        <div class="btn-row wrap">
          <button
            type="button"
            class="btn"
            onclick={() => {
              alternative = 'memory';
            }}
          >
            추억 짝 맞추기
          </button>
          <button
            type="button"
            class="btn"
            onclick={() => {
              alternative = 'sorting';
            }}
          >
            책상 정리 퍼즐
          </button>
        </div>
        <details class="stack">
          <summary>서류 받기 나의 상위 기록 5개</summary>
          {#if best > 0}<p>기존 최고 기록 {best}점</p>{/if}
          {#if personalScores.catch.length}<ol>
              {#each personalScores.catch as score, i (i)}<li>{score}점</li>{/each}
            </ol>{:else}<p>아직 새 기록이 없어요.</p>{/if}
          {#if recordNotice}<p>{recordNotice}</p>{/if}
        </details>
      {/if}
    </div>
  {/if}
</Modal>

<style>
  .game {
    display: grid;
    justify-items: center;
    gap: 6px;
  }
  .hud {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 3px 12px;
    width: 100%;
    max-width: 100%;
  }
  .hud .score strong {
    font-size: 1.25em;
  }
  .mult {
    margin-left: 6px;
    padding: 0 4px;
    background: var(--gold);
    color: #1a1c2c;
  }
  .time {
    display: inline-flex;
    align-items: center;
    gap: 3px;
  }
  .hud.rush .time {
    color: var(--warn, #b13e53);
  }
  .hearts {
    display: inline-flex;
    gap: 2px;
  }
  .heart.off {
    opacity: 0.25;
    filter: grayscale(1);
  }
  .stage {
    position: relative;
    max-width: 100%;
    box-shadow: var(--frame);
    outline-offset: 3px;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  canvas {
    display: block;
    image-rendering: crisp-edges;
    image-rendering: pixelated;
    touch-action: none;
  }
  /* 카드는 위쪽에 붙여 내용만큼만: 아래 바닥의 호봉이가 보이게 */
  .card {
    position: absolute;
    inset: 9px 9px auto;
    max-height: calc(100% - 18px);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 9px;
    overflow-y: auto;
    background: var(--panel);
    color: var(--ink);
    box-shadow: var(--frame);
    text-align: center;
  }
  .card p,
  .card ul {
    margin: 0;
  }
  .lead {
    font-size: 1.15em;
  }
  .howto,
  .stats {
    display: grid;
    gap: 3px;
    padding: 0;
    list-style: none;
    font-size: 0.9em;
  }
  .stats li {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
  }
  .final strong {
    font-size: 2em;
  }
  .bubble {
    padding: 6px 9px;
    background: var(--bubble, #f4f4f4);
    color: #1a1c2c;
    box-shadow: 0 0 0 var(--u) #1a1c2c;
  }
  .pad {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    width: 100%;
    min-height: 64px;
  }
  .side {
    min-width: 64px;
    min-height: 52px;
    touch-action: none;
  }
  .blast {
    min-height: 52px;
  }
  .pause {
    min-height: 52px;
    min-width: 52px;
  }
  .keys {
    margin: 0;
    text-align: center;
  }
</style>
