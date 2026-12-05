<script lang="ts">
  import { tick } from 'svelte';
  import { downloadText, readFileText } from '../../lib/app/files.ts';
  import {
    journeyText,
    parseJourney,
    JOURNEY_FILE,
    MAX_JOURNEY_BYTES,
    type Journey,
    type JourneyChange,
    type WorldSnapshot,
  } from '../../world/save/journey.ts';

  let {
    snapshot,
    commit,
  }: { snapshot: WorldSnapshot; commit: (change: JourneyChange) => Promise<string> } = $props();
  let pending = $state.raw<{ expected: Journey; incoming: Journey } | null>(null);
  let feedback = $state('');
  let busy = $state(false);
  let selection = 0;
  let fileInput: HTMLInputElement;
  async function finishPreview() {
    pending = null;
    await tick();
    fileInput?.focus();
  }
  async function choose(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    const expected = snapshot.data;
    const attempt = ++selection;
    pending = null;
    if (!file || !expected) return;
    try {
      const incoming = parseJourney(await readFileText(file, MAX_JOURNEY_BYTES));
      if (attempt !== selection) return;
      if (!incoming) throw new Error('invalid');
      pending = { expected, incoming };
      feedback = '';
    } catch {
      if (attempt === selection)
        feedback = '이 파일을 읽지 못했어요. 호봉월드에서 내려받은 여정 파일을 골라 주세요.';
    }
  }
  async function apply(change: JourneyChange) {
    busy = true;
    try {
      const error = await commit(change);
      feedback =
        error ||
        (change.kind === 'undo' ? '불러오기 전 여정으로 돌아왔어요.' : '파일의 여정을 적용했어요.');
    } finally {
      busy = false;
      await finishPreview();
    }
  }
</script>

<details class="stack">
  <summary>여정 파일 옮기기</summary>
  <p class="cap muted">엽서·계절 풍경·정원·물고기·집 장식·주민 인사를 한 파일에 담아요.</p>
  <div class="btn-row wrap">
    <button
      type="button"
      class="btn"
      disabled={!snapshot.data || !snapshot.writable}
      onclick={() => {
        if (snapshot.data)
          feedback = downloadText(journeyText(snapshot.data), JOURNEY_FILE)
            ? '여정 파일을 내려받았어요.'
            : '파일을 내려받지 못했어요.';
      }}
    >
      여정 파일 내려받기
    </button>
    <label class="stack">
      여정 파일 불러오기
      <input
        class="input"
        type="file"
        bind:this={fileInput}
        accept=".json,application/json"
        disabled={busy || !snapshot.writable}
        onchange={choose}
      />
    </label>
  </div>
  {#if pending}
    <div class="note stack">
      <p>파일을 적용하면 현재 여정이 바뀌어요.</p>
      <p>
        현재 여정 · 엽서 {snapshot.data?.postcards.length ?? 0}장 · 풍경 {snapshot.data?.scenery
          .length ?? 0}개 · 물고기 {snapshot.data?.life.fish.length ?? 0}종<br />
        파일의 여정 · 엽서 {pending.incoming.postcards.length}장 · 풍경 {pending.incoming.scenery
          .length}개 · 물고기 {pending.incoming.life.fish.length}종
      </p>
      <p class="cap muted">
        정원·집 장식·주민 인사도 함께 바뀌어요. 다음 월드 기록을 남기기 전까지 되돌릴 수 있어요.
      </p>
      <div class="btn-row wrap">
        <button
          type="button"
          class="btn primary"
          disabled={busy || !snapshot.writable}
          onclick={() => pending && apply({ kind: 'import', ...pending })}
        >
          이 여정 적용
        </button>
        <button
          type="button"
          class="btn"
          disabled={busy}
          onclick={() => {
            feedback = '';
            void finishPreview();
          }}
        >
          취소
        </button>
      </div>
    </div>
  {/if}
  {#if snapshot.undo && snapshot.data}
    <button
      type="button"
      class="btn"
      disabled={busy}
      onclick={() =>
        snapshot.data &&
        snapshot.undo &&
        apply({ kind: 'undo', expected: snapshot.data, previous: snapshot.undo })}
    >
      불러오기 전 여정으로 되돌리기
    </button>
    <p class="cap muted">다음 월드 기록을 남기기 전까지 되돌릴 수 있어요.</p>
  {/if}
  <p class="cap" role="status">{feedback}</p>
</details>
