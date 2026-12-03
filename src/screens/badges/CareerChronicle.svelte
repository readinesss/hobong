<script lang="ts">
  import { careerChronicle, type ChronicleProfile } from '../../lib/chronicle.ts';
  import { formatKorean, type Ymd } from '../../lib/calc/date.ts';

  let { profile, today }: { profile: ChronicleProfile; today: Ymd } = $props();
  const entries = $derived(careerChronicle(profile, today));
</script>

<details class="well chronicle" id="career-chronicle">
  <summary>나의 공직 연대기 · {entries.length}개의 기록</summary>
  <p class="cap muted">
    저장된 임용·직급·호봉 기준일만 모았어요. 지나온 모든 승진이나 승급을 뜻하지는 않아요.
  </p>
  {#if entries.length === 0}
    <p>아직 보여 줄 경력 기록이 없어요.</p>
  {:else}
    <ol>
      {#each entries as entry (entry.id)}
        <li>
          <time class="cap muted" datetime={entry.date}>{formatKorean(entry.date, false)}</time>
          <span>{entry.title}</span>
        </li>
      {/each}
    </ol>
  {/if}
</details>

<style>
  .chronicle {
    margin-top: 9px;
    padding: 9px;
  }
  summary {
    min-height: 44px;
    line-height: 44px;
    cursor: pointer;
  }
  p {
    margin-top: 6px;
  }
  ol {
    display: grid;
    gap: 9px;
    margin-top: 9px;
    padding-inline-start: 12px;
    border-inline-start: var(--u) solid var(--line);
    list-style: none;
  }
  li {
    display: grid;
    gap: 3px;
  }
</style>
