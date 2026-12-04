<script lang="ts">
  import { LEGACY_NEST_PLAY_ENABLED } from '../../lib/character/companion-mode.ts';
  import { prefs } from '../../lib/app/prefs.svelte.ts';
  import { resolveLook, type Look } from '../../lib/character/look.ts';
  import { defaultLook } from '../../lib/store/defaults.ts';
  import { hatchlingColors, LINEAGE_LIMIT, type Hatchling } from '../../lib/character/lineage.ts';
  import {
    NAMES,
    THEMES,
    KEEPSAKE_TRAITS,
    newNest,
    PERSONALITIES,
    PERSONALITY_NAMES,
    PERSONALITY_STORIES,
    THEME_STORIES,
    type EggTheme,
    type Personality,
  } from '../../lib/character/nest.ts';
  import { characterRules } from '../../lib/character/rules.ts';
  import Modal from '../../lib/ui/Modal.svelte';
  import Sprite from '../../lib/ui/Sprite.svelte';
  import PixelNestBackground from '../../lib/ui/PixelNestBackground.svelte';

  let {
    look,
    onclose,
    personality,
  }: { look: Look; onclose: () => void; personality?: Personality } = $props();
  const nest = $derived(prefs.value.nest ?? newNest());
  const activePersonality = $derived(
    nest.followMemory ? (personality ?? nest.personality) : nest.personality,
  );
  let selected = $state<EggTheme>('sun');
  let message = $state('');
  let revealed = $state<EggTheme | null>(null);
  let revealedTrait = $state<Personality>();
  let revealedChild = $state<Hatchling>();
  let parent = $state('');
  const history = $derived(nest.lineage ?? []);
  const ancestor = $derived(history.find((child) => child.id === parent));

  function childLook(child: Hatchling) {
    return resolveLook(characterRules, 'chick', 1, 'off', {
      ...defaultLook(),
      ...hatchlingColors(child.bodyTheme, child.inherited),
    });
  }
  let demo = $state(0);

  function toggleMotion(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    prefs.changeNest({ kind: 'autonomous', value: input.checked });
  }

  function warm() {
    const result = prefs.changeNest({ kind: 'warm' }, nest.egg);
    message = result.applied ? '알이 따뜻해졌어요.' : '알 상태가 바뀌었어요. 다시 확인해 주세요.';
  }

  function cancel() {
    const result = prefs.changeNest({ kind: 'cancel' }, nest.egg);
    message = result.applied ? '알을 내려놓았어요.' : '알 상태가 바뀌었어요.';
  }

  function lay() {
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
    const result = prefs.changeNest(
      { kind: 'lay', theme: selected, inherited: activePersonality, id, parent: parent || null },
      null,
    );
    revealed = null;
    message = result.applied ? '새 기념 알이 생겼어요.' : '알 또는 계보 상태를 다시 확인해 주세요.';
  }

  function hatch() {
    const egg = nest.egg;
    if (!egg || egg.stage !== 2) return;
    const result = prefs.changeNest({ kind: 'hatch' }, egg);
    if (!result.applied) {
      message = '알 상태가 바뀌었어요. 다시 확인해 주세요.';
      return;
    }
    revealed = egg.theme;
    revealedTrait = egg.inherited;
    revealedChild = egg.child;
    message = `${NAMES[egg.theme]}의 기념을 도감에서 확인해 보세요!`;
  }
</script>

<Modal title="호봉이의 둥지" icon="icon-feather" {onclose}>
  <div class="stack wide" id="hobong-nest">
    <div
      class="nest-stage"
      data-theme={LEGACY_NEST_PLAY_ENABLED ? (nest.egg?.theme ?? revealed ?? selected) : 'sun'}
    >
      <PixelNestBackground />
      {#if LEGACY_NEST_PLAY_ENABLED && nest.egg}
        {#key nest.egg.stage}
          <div class="shell">
            <Sprite sprite={characterRules.egg} frame={nest.egg.stage} scale={3} animate={false} />
          </div>
        {/key}
        <p>{NAMES[nest.egg.theme]}의 알 · {nest.egg.stage}/2</p>
        {#if nest.egg.inherited}
          <p class="cap">이어받은 성격: {PERSONALITY_NAMES[nest.egg.inherited]}</p>
        {/if}
        <progress max="2" value={nest.egg.stage} aria-label="알 품기 진행률"></progress>
      {:else if LEGACY_NEST_PLAY_ENABLED && revealed && nest.collection.includes(revealed)}
        <div class="reveal" data-testid="nest-reveal">
          {#if revealedChild}
            <Sprite
              look={childLook(revealedChild)}
              scale={3}
              animate={false}
              pose={{ smile: revealedTrait === 'lively' }}
              label="새로 태어난 솜봉이"
            />
          {:else}
            <Sprite sprite={characterRules.egg} frame={3} scale={3} animate={false} />
          {/if}
        </div>
        <p>{NAMES[revealed]}의 기념이 태어났어요!</p>
        <p class="cap">{THEME_STORIES[revealed]}</p>
        {#if revealedTrait}
          <p class="cap">이어받은 성격: {PERSONALITY_NAMES[revealedTrait]}</p>
        {/if}
        {#if revealedChild}<p>{revealedChild.generation}세대 솜봉이</p>{/if}
        <button type="button" class="btn small" onclick={() => (revealed = null)}>둥지로</button>
      {:else}
        {#key demo}
          <div class="friend" class:demo={demo > 0} data-personality={activePersonality}>
            <Sprite {look} scale={3} animate={false} label="둥지의 호봉이" />
          </div>
        {/key}
        <p>오늘도 편하게 쉬어 가요.</p>
      {/if}
    </div>
    <p class="cap muted">이 기기에서 즐기는 놀이예요. 동반자 패키지로 옮길 수 있어요.</p>
    <p class="cap muted">저장소를 지우면 사라질 수 있어요.</p>
    {#if prefs.saveState !== 'saved'}
      <div class="stack" role="status">
        {#if prefs.saveState === 'conflict'}
          <p>다른 탭의 기록과 달라요. 이 탭의 미저장 기록도 남겨 두었어요.</p>
          <p>다른 탭을 확인해 주세요. 이 탭을 닫으면 미저장 기록은 사라질 수 있어요.</p>
        {:else}
          <p>저장하지 못했어요. 이 탭을 닫기 전에 다시 저장해 주세요.</p>
        {/if}
        <button type="button" class="btn small" onclick={() => prefs.retrySave()}>다시 저장</button>
      </div>
    {/if}
    <fieldset class="stack">
      <legend>호봉이의 성격</legend>
      {#if nest.followMemory}
        <p class="cap">추억에 맞춰 성장 중이에요. 직접 성격을 고르면 이 모드는 꺼져요.</p>
      {/if}
      <div class="btn-row wrap">
        {#each PERSONALITIES as personality (personality)}
          <button
            type="button"
            class="btn"
            aria-pressed={!nest.followMemory && nest.personality === personality}
            onclick={() => prefs.changeNest({ kind: 'personality', value: personality })}
          >
            {PERSONALITY_NAMES[personality]}
          </button>
        {/each}
      </div>
      <label class="row">
        <input type="checkbox" checked={nest.autonomous} onchange={toggleMotion} />
        가끔 스스로 움직이기
      </label>
      <p class="cap">{PERSONALITY_STORIES[activePersonality]}</p>
      <button
        type="button"
        class="btn small"
        disabled={LEGACY_NEST_PLAY_ENABLED && nest.egg !== null}
        onclick={() => {
          revealed = null;
          demo += 1;
          message = PERSONALITY_STORIES[activePersonality];
        }}
      >
        호봉이와 놀기
      </button>
      <p class="cap muted">성격은 몸짓만 바꿔요.</p>
      <p class="cap muted">움직임 줄이기에서는 가만히 있어요.</p>
    </fieldset>
    {#if LEGACY_NEST_PLAY_ENABLED}
      <fieldset class="stack">
        <legend>기념 알</legend>
        {#if nest.egg}
          <p class="cap">시간 제한도, 돌보지 않을 때의 불이익도 없어요.</p>
          <div class="btn-row wrap">
            {#if nest.egg.stage < 2}
              <button type="button" class="btn primary" onclick={warm}>알 품기</button>
            {:else}
              <button type="button" class="btn primary" onclick={hatch}>부화시키기</button>
            {/if}
            <button type="button" class="btn" onclick={cancel}>알 내려놓기</button>
          </div>
        {:else}
          <div class="btn-row wrap">
            {#each THEMES as theme (theme)}
              <button
                type="button"
                class="btn"
                aria-pressed={selected === theme}
                onclick={() => (selected = theme)}
              >
                {NAMES[theme]}
              </button>
            {/each}
          </div>
          <p class="cap">{THEME_STORIES[selected]}</p>
          <label class="stack">
            계승할 부모 솜봉이
            <select class="input" bind:value={parent}>
              <option value="">현재 호봉이 · 새 계보</option>
              {#each history as child, index (child.id)}
                <option value={child.id}>
                  {index + 1}번 · {NAMES[child.theme]} · {child.generation}세대
                </option>
              {/each}
            </select>
          </label>
          {#if ancestor}
            <p class="cap">부모의 몸 색과 성격을 이어받아요. 새 알의 테마는 직접 선택해요.</p>
          {/if}
          <button
            type="button"
            class="btn primary"
            disabled={history.length >= LINEAGE_LIMIT}
            onclick={lay}
          >
            알 낳기
          </button>
          {#if history.length >= LINEAGE_LIMIT}<p>
              개체 기록 한도에 도달했어요. 기존 개체는 보존해요.
            </p>{/if}
        {/if}
        <p role="status">{message}</p>
      </fieldset>
      <fieldset class="stack">
        <legend>기념 도감 ({nest.collection.length}/{THEMES.length})</legend>
        <ul class="collection">
          {#each THEMES as theme (theme)}
            <li data-theme={theme} class:collected={nest.collection.includes(theme)}>
              <div class="keepsake" aria-hidden="true">
                <Sprite
                  sprite={characterRules.egg}
                  frame={nest.collection.includes(theme) ? 3 : 0}
                  scale={1}
                  animate={false}
                />
              </div>
              <p>{NAMES[theme]} · {nest.collection.includes(theme) ? '모았어요' : '아직'}</p>
            </li>
          {/each}
        </ul>
        <p class="cap muted">같은 알은 기본 도감 한 칸만 채워요.</p>
        <p>성격 계승 도감 ({nest.traits?.length ?? 0}/{KEEPSAKE_TRAITS.length})</p>
        <ul class="collection">
          {#each THEMES as theme (theme)}
            <li data-theme={theme}>
              <p>{NAMES[theme]}</p>
              {#each PERSONALITIES as trait (trait)}
                <p class="cap">
                  {PERSONALITY_NAMES[trait]} · {nest.traits?.includes(`${theme}:${trait}`)
                    ? '모았어요'
                    : '아직'}
                </p>
              {/each}
            </li>
          {/each}
        </ul>
        <p class="cap muted">
          새 알은 선택한 부모 또는 현재 호봉이의 성격을 이어받아요. 기존 알과 도감은 그대로예요.
        </p>
        <details>
          <summary>개체별 계보 ({history.length}/{LINEAGE_LIMIT})</summary>
          <p class="cap muted">
            한 부모의 색과 성격을 이어받는 놀이용 계승이에요. 기존 도감에는 개체를 임의로 추가하지
            않아요.
          </p>
          <ol class="lineage">
            {#each history as child, index (child.id)}
              <li class="row">
                <Sprite
                  look={childLook(child)}
                  scale={1}
                  animate={false}
                  pose={{ smile: child.inherited === 'lively' }}
                />
                <div class="stack">
                  <p>{index + 1}번 · {NAMES[child.theme]} · {child.generation}세대</p>
                  <p class="cap">
                    {PERSONALITY_NAMES[child.inherited]} · {child.parent
                      ? '부모 ' + (history.findIndex((item) => item.id === child.parent) + 1) + '번'
                      : '새 계보'}
                  </p>
                </div>
              </li>
            {/each}
          </ol>
        </details>
      </fieldset>
    {:else}
      <p class="cap muted">이전 놀이 기록은 동반자 패키지에 그대로 보존해요.</p>
      <p role="status">{message}</p>
    {/if}
  </div>
</Modal>

<style>
  .nest-stage {
    position: relative;
    isolation: isolate;
    overflow: hidden;
    display: grid;
    justify-items: center;
    gap: 6px;
    background: var(--stage);
    color: var(--ink);
    padding: 12px;
    box-shadow: var(--frame);
    text-align: center;
  }
  [data-theme='sun'] {
    --nest-accent: #ef7d57;
  }
  [data-theme='leaf'] {
    --nest-accent: #38b764;
  }
  [data-theme='star'] {
    --nest-accent: #6b9de3;
  }
  .nest-stage p {
    background: var(--panel-2);
    padding: 3px 6px;
  }
  .shell,
  .friend,
  .reveal {
    border-bottom: 4px solid var(--nest-accent);
  }
  .shell {
    animation: cradle 320ms ease-out;
  }
  .reveal {
    animation: reveal 540ms ease-out;
  }
  .friend.demo[data-personality='calm'] {
    animation: cradle 700ms ease-in-out;
  }
  .friend.demo[data-personality='lively'] {
    animation: reveal 540ms ease-out;
  }
  .friend.demo[data-personality='curious'] {
    animation: peek 700ms ease-in-out;
  }
  progress {
    max-width: 100%;
    accent-color: var(--nest-accent);
  }
  fieldset {
    min-width: 0;
    border: 1px solid var(--ink-2);
    padding: 8px;
  }
  .collection {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 6px;
  }
  .collection li {
    display: grid;
    justify-items: center;
    text-align: center;
    padding: 6px 2px;
    border-bottom: 4px solid var(--nest-accent);
    overflow-wrap: anywhere;
  }
  .collection li:not(.collected) .keepsake {
    opacity: 0.65;
  }
  .collected {
    background: var(--panel-2);
    font-weight: bold;
  }
  button[aria-pressed='true'] {
    box-shadow: inset 0 0 0 2px currentColor;
  }
  @keyframes cradle {
    0%,
    100% {
      transform: none;
    }
    50% {
      transform: rotate(-4deg);
    }
  }
  @keyframes reveal {
    0%,
    100% {
      transform: none;
    }
    40% {
      transform: translateY(-12px);
    }
  }
  @keyframes peek {
    0%,
    100% {
      transform: none;
    }
    50% {
      transform: translateX(8px);
    }
  }
  :global(html[data-motion='reduced']) .shell,
  :global(html[data-motion='reduced']) .reveal,
  :global(html[data-motion='reduced']) .friend.demo {
    animation: none !important;
  }
  @media (prefers-reduced-motion: reduce) {
    .shell,
    .reveal,
    .friend.demo {
      animation: none !important;
    }
  }
</style>
