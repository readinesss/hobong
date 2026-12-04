<script lang="ts">
  import { clock } from '../../lib/app/clock.svelte.ts';
  import { life } from '../../lib/app/life.svelte.ts';
  import {
    companionHobby,
    HOBBY_NAMES,
    lifeAlbum,
    type CivilAlbumDates,
  } from '../../lib/character/life-album.ts';

  let { civil }: { civil?: CivilAlbumDates } = $props();
  const hobby = $derived(companionHobby(life.value, clock.today));
  const entries = $derived(lifeAlbum(life.value, clock.today, civil));
  let disclosure: HTMLDetailsElement;
  let heading: HTMLElement;
  export function showCare() {
    filter = 'care';
    limit = 12;
    disclosure.open = true;
    heading.focus();
    heading.scrollIntoView({ block: 'nearest' });
  }
  let filter = $state('all');
  let limit = $state(12);
  const filtered = $derived(
    entries.filter(
      (entry) =>
        filter === 'all' ||
        (filter === 'care'
          ? entry.kind === 'firstCare' || entry.kind === 'care'
          : entry.kind !== 'firstCare' && entry.kind !== 'care'),
    ),
  );
</script>

<details class="stack" bind:this={disclosure}>
  <summary bind:this={heading}>호봉이와 나의 인생 앨범</summary>
  <p>
    함께한 교감 {hobby.days}일 · {hobby.first ? '첫 교감 ' + hobby.first : '첫 추억을 기다려요'}
  </p>
  <p>요즘 좋아하는 것: {hobby.hobby ? HOBBY_NAMES[hobby.hobby] : '발견 중'}</p>
  {#if hobby.milestones.length}
    <div class="row wrap" aria-label="교감 기념일">
      {#each hobby.milestones as days (days)}
        <span class="tag blue">{days}일 기념</span>
      {/each}
    </div>
  {/if}
  <p class="cap muted">최근 최대 30개의 교감에서 취미를 발견해요. 쉬어도 기록은 사라지지 않아요.</p>
  <label class="stack">
    앨범 종류
    <select class="input" bind:value={filter} onchange={() => (limit = 12)}>
      <option value="all">모든 기록</option>
      <option value="care">우리의 교감</option>
      <option value="work">일터와 생활</option>
    </select>
  </label>
  {#if filtered.length}
    <ol class="stack">
      {#each filtered.slice(0, limit) as entry (entry.key)}
        <li>
          <span class="cap">{entry.day}</span> · {entry.title}
        </li>
      {/each}
    </ol>
    {#if filtered.length > limit}
      <button type="button" class="btn small" onclick={() => (limit += 12)}>
        이전 추억 더 보기
      </button>
    {/if}
  {:else}
    <p>아직 남겨진 기록이 없어요.</p>
  {/if}
  <p class="cap muted">
    기존 기록의 날짜를 모아 보여 줘요. 실제 만남 전의 기록은 함께 경험한 추억으로 간주하지 않으며,
    계산상 정년일은 실제 퇴직 확정과 달라요. 같은 날짜의 같은 종류는 한 장으로 표시해요.
  </p>
</details>
