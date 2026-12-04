<script lang="ts">
  import notice from '../../../data/recruitment-2026-9-reference.json';
  let { onchoose }: { onchoose: (label: string, police: boolean) => void } = $props();
  let query = $state('');
  const matches = $derived(
    notice.rows.filter((row) =>
      (row.series + ' ' + row.jikryu + ' ' + row.unit).includes(query.trim()),
    ),
  );
</script>

<details>
  <summary>2026년 국가직 9급 채용 공고 참고</summary>
  <p class="cap muted">
    인사혁신처 공고 제2026-1호, 16~18쪽. 당초 공고이며 변경 공고·최종 선발·세부 지역은 별도 확인해
    주세요. 개인의 구분모집 세부 자격은 입력받지 않아요.
  </p>
  <label class="stack">
    2026년 모집 검색 <input class="input" bind:value={query} maxlength="50" />
  </label>
  {#each matches as row, i (i)}
    <button
      type="button"
      class="btn"
      onclick={() =>
        onchoose(
          '2026 국가직 9급 공채 · ' +
            row.series +
            '(' +
            row.jikryu +
            ') · ' +
            row.unit +
            ' · 공고 제2026-1호',
          row.unit === '경찰청 전국',
        )}
    >
      {row.series}({row.jikryu}) · {row.unit}
    </button>
  {/each}
</details>
