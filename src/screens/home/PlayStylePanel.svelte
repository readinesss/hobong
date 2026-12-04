<script lang="ts">
  import { prefs } from '../../lib/app/prefs.svelte.ts';
  import { PLAY_STYLES, PLAY_AXES, isPlayStyle } from '../../lib/character/play-style.ts';

  let { compact = false }: { compact?: boolean } = $props();
  const selected = $derived(prefs.value.nest?.playStyle);
</script>

<details class="stack">
  <summary>호봉이의 놀이 성향{selected ? ' · ' + selected : ''}</summary>
  <p class="cap muted">MBTI식 네 축을 활용한 게임 설정이에요. 사람의 성격검사가 아니에요.</p>
  <label class="stack">
    호봉이의 놀이 유형
    <select
      class="input"
      value={selected ?? ''}
      onchange={(event) => {
        const value = event.currentTarget.value;
        prefs.changeNest({ kind: 'playStyle', value: isPlayStyle(value) ? value : null });
      }}
    >
      <option value="">기존 성격 사용</option>
      {#each PLAY_STYLES as style (style)}
        <option value={style}>{style}</option>
      {/each}
    </select>
  </label>
  {#if selected}
    {#each PLAY_AXES as axis, i (i)}
      <p class="cap">{axis.letters[0] === selected[i] ? axis.labels[0] : axis.labels[1]}</p>
    {/each}
  {/if}
  {#if !compact}
    <p class="cap muted">선택하면 홈 대사와 자율 동작에 우선 적용해요. 기존 추억과 성격은 남아요.</p>
  {/if}
  <p class="cap muted">선택형 움직임을 켠 경우에만 스스로 움직여요. 인사·보수와는 무관해요.</p>
</details>
