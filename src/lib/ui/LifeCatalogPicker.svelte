<script lang="ts">
  import raw from '../../../data/life-catalog-reference.json';
  import type { WorkScope } from '../character/life.ts';

  let { scope, onchoose }: { scope: WorkScope; onchoose: (field: string, note: string) => void } =
    $props();
  let query = $state('');
  let historical = $state(false);
  const matches = $derived.by(() => {
    const q = query.trim().toLocaleLowerCase();
    if (!q) return [];
    return raw.groups
      .filter(
        (group) =>
          (scope === '직접 기록' || scope === group.scope) &&
          (historical || group.status === '기존 앱 수록 판본'),
      )
      .flatMap((group) =>
        group.series.flatMap((series) =>
          [series.name, ...series.jikryu.filter((name) => name !== series.name)]
            .filter((name) => (series.name + ' ' + name).toLocaleLowerCase().includes(q))
            .map((name) => ({
              field: name === series.name ? name : series.name + ' / ' + name,
              note: group.scope + ' · ' + group.source + ' · ' + group.status,
            })),
        ),
      );
  });
</script>

<details>
  <summary>직렬·직류 참고 목록 검색</summary>
  <div class="stack">
    <p class="cap muted">
      현재 앱 수록 목록과 연구 판본을 구분해요. 실제 임용 기록을 확인하고 선택해 주세요. 인사계산은
      바뀌지 않아요.
    </p>
    <label class="stack">
      직렬·직류 검색
      <input class="input" bind:value={query} maxlength="80" />
    </label>
    <label class="row">
      <input type="checkbox" bind:checked={historical} />
      현행 효력 미확인 연구 판본도 보기
    </label>
    {#if query.trim()}
      <p class="cap">검색 결과 {matches.length}개 (최대 30개 표시)</p>
      {#each matches.slice(0, 30) as item, i (i)}
        <button type="button" class="btn result" onclick={() => onchoose(item.field, item.note)}>
          <span>{item.field}</span>
          <small>{item.note}</small>
        </button>
      {/each}
      {#if matches.length === 0}
        <p class="cap muted">목록에 없으면 직접 기록해 주세요.</p>
      {/if}
    {/if}
  </div>
</details>

<style>
  .result {
    display: grid;
    justify-items: start;
    text-align: left;
    white-space: normal;
    overflow-wrap: anywhere;
  }
</style>
