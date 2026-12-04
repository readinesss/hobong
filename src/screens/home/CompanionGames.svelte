<script lang="ts">
  import { onMount } from 'svelte';
  import { memoryDeck, memoryPoints, shuffle, SORT_TASKS } from '../../lib/game/companion-games.ts';
  import { loadScores, saveScore, type GameId } from '../../lib/game/records.ts';
  import { clock } from '../../lib/app/clock.svelte.ts';
  import { life } from '../../lib/app/life.svelte.ts';
  import { bond } from '../../lib/character/life.ts';

  let { mode, onback }: { mode: 'memory' | 'sorting'; onback: () => void } = $props();
  let round = 0;
  let deck = $state(memoryDeck(Date.now()));
  let tasks = $state(shuffle(SORT_TASKS, Date.now()));
  let chosen = $state<number[]>([]);
  let matched = $state<number[]>([]);
  let moves = $state(0);
  let index = $state(0);
  let correct = $state(0);
  let result = $state<number | null>(null);
  let message = $state('');
  let memoryNotice = $state('');
  let scores = $state(loadScores());
  let previous = $state<number | null>(null);
  const id: GameId = $derived(mode);
  onMount(() => life.load());

  function finish(score: number) {
    if (result !== null) return;
    result = score;
    const record = saveScore(id, score);
    scores = record.scores;
    previous = record.previous;
    message = record.saved ? '내 기록에 저장했어요.' : '기록을 저장하지 못했어요.';
  }
  function choose(i: number) {
    if (result !== null || matched.includes(i) || chosen.includes(i) || chosen.length >= 2) return;
    chosen = [...chosen, i];
    if (chosen.length === 2) {
      moves += 1;
      const [a, b] = chosen;
      if (a !== undefined && b !== undefined && deck[a] === deck[b]) {
        matched = [...matched, a, b];
        chosen = [];
        message = '짝을 찾았어요!';
        if (matched.length === deck.length) finish(memoryPoints(moves));
      } else message = '다른 그림이에요. 다음으로 넘어가요.';
    }
  }
  function answer(box: string) {
    if (result !== null || index >= tasks.length) return;
    const right = tasks[index]?.box === box;
    if (right) correct += 1;
    message = right ? '정답이에요!' : '다음 물건을 정리해 봐요.';
    index += 1;
    if (index === tasks.length) finish(correct * 100);
  }
  function restart() {
    round += 1;
    deck = memoryDeck(Date.now() + round);
    tasks = shuffle(SORT_TASKS, Date.now() + round);
    chosen = [];
    matched = [];
    moves = 0;
    index = 0;
    correct = 0;
    result = null;
    message = '';
    memoryNotice = '';
    previous = null;
  }
  function remember() {
    if (result === null) return;
    life.load();
    if (life.status !== 'saved') {
      memoryNotice = '생활 기록의 저장 상태를 확인해 주세요.';
      return;
    }
    if (life.value.days.includes(clock.today)) {
      memoryNotice = '오늘의 교감은 이미 기록했어요.';
      return;
    }
    const next = bond(life.value, clock.today, 'play');
    memoryNotice =
      life.set(next) && life.status === 'saved'
        ? '오늘의 놀이 추억을 남겼어요!'
        : '추억을 저장하지 못했어요.';
  }
</script>

<section
  class="stack wide side-game"
  aria-label={mode === 'memory' ? '추억 짝 맞추기' : '책상 정리 퍼즐'}
>
  <h2>{mode === 'memory' ? '추억 짝 맞추기' : '책상 정리 퍼즐'}</h2>
  <p class="cap">시간 제한 없이 호봉이와 즐겨요. 점수는 인사·보수와 무관해요.</p>
  {#if result === null}
    {#if mode === 'memory'}
      <p>짝 {matched.length / 2}/6 · 시도 {moves}번</p>
      <div class="memory-grid">
        {#each deck as card, i (i)}
          <button
            type="button"
            class="btn"
            disabled={matched.includes(i) || chosen.includes(i) || chosen.length >= 2}
            aria-label={matched.includes(i) || chosen.includes(i) ? card : '카드 ' + (i + 1)}
            onclick={() => choose(i)}
          >
            {matched.includes(i) || chosen.includes(i) ? card : '?'}
          </button>
        {/each}
      </div>
      {#if chosen.length === 2}<button
          type="button"
          class="btn"
          onclick={() => {
            chosen = [];
            message = '';
          }}
        >
          다음 카드 고르기
        </button>{/if}
    {:else}
      <p>{index + 1}/{tasks.length} · 맞힌 개수 {correct}</p>
      <p class="object">{tasks[index]?.label}</p>
      <div class="btn-row wrap">
        {#each ['서류', '취미', '휴식'] as box (box)}<button
            type="button"
            class="btn"
            onclick={() => answer(box)}
          >
            {box} 상자
          </button>{/each}
      </div>
    {/if}
  {:else}
    <p class="object">완료! {result}점</p>
    <p>
      {previous === null
        ? '첫 개인 기록이에요.'
        : '이전 최고 기록 ' +
          previous +
          '점 · ' +
          (result > previous
            ? '새 기록!'
            : result === previous
              ? '최고 기록과 같아요.'
              : '다시 도전해 봐요.')}
    </p>
    <button type="button" class="btn" onclick={remember}>오늘의 놀이 추억 남기기</button>
    {#if memoryNotice}<p role="status">{memoryNotice}</p>{/if}
    <button type="button" class="btn primary" onclick={restart}>다시 하기</button>
  {/if}
  <p role="status">{message}</p>
  <details class="stack">
    <summary>나의 상위 기록 5개</summary>
    {#if scores[id].length}<ol>
        {#each scores[id] as score, i (i)}<li>{score}점</li>{/each}
      </ol>{:else}<p>아직 기록이 없어요.</p>{/if}
  </details>
  <button type="button" class="btn" onclick={onback}>미니게임 선택으로</button>
</section>

<style>
  .side-game {
    width: 100%;
    min-width: 0;
  }
  .memory-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 9px;
  }
  .memory-grid button {
    min-height: 60px;
  }
  .object {
    padding: 18px;
    background: var(--input);
    text-align: center;
    font-size: 1.3em;
  }
</style>
