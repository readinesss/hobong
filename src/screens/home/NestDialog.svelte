<script lang="ts">
  import { prefs } from '../../lib/app/prefs.svelte.ts';
  import type { Look } from '../../lib/character/look.ts';
  import {
    NAMES,
    THEMES,
    newNest,
    PERSONALITIES,
    PERSONALITY_NAMES,
    type EggTheme,
  } from '../../lib/character/nest.ts';
  import { characterRules } from '../../lib/character/rules.ts';
  import Modal from '../../lib/ui/Modal.svelte';
  import Sprite from '../../lib/ui/Sprite.svelte';

  let { look, onclose }: { look: Look; onclose: () => void } = $props();
  const nest = $derived(prefs.value.nest ?? newNest());
  let selected = $state<EggTheme>('sun');
  let message = $state('');

  function toggleMotion(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    prefs.changeNest({ kind: 'autonomous', value: input.checked });
  }

  function warm() {
    prefs.changeNest({ kind: 'warm' });
  }

  function cancel() {
    prefs.changeNest({ kind: 'cancel' });
    message = '알을 내려놓았어요.';
  }

  function hatch() {
    const theme = nest.egg?.theme;
    if (!theme || nest.egg?.stage !== 2) return;
    const result = prefs.changeNest({ kind: 'hatch' });
    message = result.egg ? '알 상태가 바뀌었어요.' : '부화 기록을 확인해 주세요.';
  }
</script>

<Modal title="호봉이의 둥지" icon="icon-feather" {onclose}>
  <div class="stack wide" id="hobong-nest">
    <div class="nest-stage">
      {#if nest.egg}
        <div class="shell" data-theme={nest.egg.theme}>
          <Sprite sprite={characterRules.egg} frame={nest.egg.stage} scale={3} animate={false} />
        </div>
        <p>{NAMES[nest.egg.theme]}의 알 · {nest.egg.stage}/2</p>
      {:else}
        <Sprite {look} scale={3} animate={false} label="둥지의 호봉이" />
        <p>오늘도 편하게 쉬어 가요.</p>
      {/if}
    </div>
    <p class="cap muted">
      이 기기 전용 놀이예요. 패키지에 담기지 않아요.
    </p>
    <p class="cap muted">저장소를 지우면 사라질 수 있어요.</p>
    <fieldset class="stack">
      <legend>호봉이의 성격</legend>
      <div class="btn-row wrap">
        {#each PERSONALITIES as personality (personality)}
          <button
            type="button"
            class="btn"
            aria-pressed={nest.personality === personality}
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
      <p class="cap muted">성격은 몸짓만 바꿔요.</p>
      <p class="cap muted">움직임 줄이기에서는 가만히 있어요.</p>
    </fieldset>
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
        <button
          type="button"
          class="btn primary"
          onclick={() => {
            prefs.changeNest({ kind: 'lay', theme: selected });
            message = '새 기념 알이 생겼어요.';
          }}
        >
          알 낳기
        </button>
      {/if}
      <p role="status">{message}</p>
    </fieldset>
    <fieldset class="stack">
      <legend>기념 도감 ({nest.collection.length}/{THEMES.length})</legend>
      <ul class="collection">
        {#each THEMES as theme (theme)}
          <li data-theme={theme} class:collected={nest.collection.includes(theme)}>
            {NAMES[theme]} · {nest.collection.includes(theme) ? '모았어요' : '아직'}
          </li>
        {/each}
      </ul>
      <p class="cap muted">같은 알은 도감 한 칸만 채워요.</p>
    </fieldset>
  </div>
</Modal>

<style>
  .nest-stage {
    display: grid;
    justify-items: center;
    background: var(--stage);
    color: #1a1c2c;
    padding: 8px;
    box-shadow: var(--frame);
  }
  .shell {
    border-bottom: 4px solid #ef7d57;
  }
  fieldset {
    min-width: 0;
    border: 1px solid var(--ink-2);
    padding: 8px;
  }
  .collection {
    display: grid;
    gap: 6px;
  }
  .collection li {
    padding: 6px;
    border-left: 4px solid #ef7d57;
  }
  [data-theme='leaf'] {
    border-color: #38b764;
  }
  [data-theme='star'] {
    border-color: #3b5dc9;
  }
  .collected {
    background: var(--panel-2);
    font-weight: bold;
  }
  button[aria-pressed='true'] {
    box-shadow: inset 0 0 0 2px currentColor;
  }
</style>
