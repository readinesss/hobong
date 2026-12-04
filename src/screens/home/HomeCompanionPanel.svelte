<script lang="ts">
  import { tick } from 'svelte';
  import Icon from '../../lib/ui/Icon.svelte';
  import { clock } from '../../lib/app/clock.svelte.ts';
  import { life } from '../../lib/app/life.svelte.ts';
  import { prefs } from '../../lib/app/prefs.svelte.ts';
  import { view } from '../../lib/app/view.svelte.ts';
  import { mainPlayStyle } from '../../lib/character/family-profile.ts';
  import { playReply } from '../../lib/character/play-style.ts';
  import { bond, type CareAction } from '../../lib/character/life.ts';
  import { companionWelcome } from '../../lib/character/companion-context.ts';
  import PlayStylePanel from './PlayStylePanel.svelte';
  import LifeAlbumPanel from './LifeAlbumPanel.svelte';

  let { onlife }: { onlife: () => void } = $props();
  let album = $state<ReturnType<typeof LifeAlbumPanel>>();
  const savedToday = $derived(life.status === 'saved' && life.value.days.includes(clock.today));
  let careReply = $state('');
  let careButton = $state<HTMLButtonElement>();
  let replyDay = $state('');
  const activities = [
    { action: 'rest', label: '함께 쉬기' },
    { action: 'learn', label: '함께 배우기' },
    { action: 'play', label: '함께 놀기' },
  ] as const;
  const welcome = $derived(companionWelcome(life.value.days, clock.today));
  const style = $derived(
    mainPlayStyle(
      prefs.value.nest?.playStyle,
      prefs.value.nest?.followMemory,
      life.value.memories,
      clock.today,
    ),
  );
  function recordCare(action: CareAction = 'care') {
    replyDay = clock.today;
    life.load();
    if (life.status !== 'saved') {
      careReply = '생활 기록의 저장 상태를 먼저 확인해 주세요.';
      return;
    }
    const before = life.value;
    const next = bond(before, clock.today, action);
    if (next === before) {
      careReply = before.days.includes(clock.today)
        ? '오늘의 추억은 이미 남겼어요. 다시 만나도 반가워요!'
        : '추억 기록 한도를 확인해 주세요.';
      return;
    }
    if (!life.set(next) || life.status !== 'saved') {
      careReply = '추억을 아직 저장하지 못했어요. 생활 성장에서 다시 저장해 주세요.';
      return;
    }
    careReply = style ? playReply(style, action) : '오늘의 따뜻한 추억을 남겼어요!';
    if (action !== 'care') void tick().then(() => careButton?.focus({ preventScroll: true }));
  }
</script>

<section class="companion-tools" aria-labelledby="home-companion-title">
  <div class="companion-head">
    <div class="stack">
      <h2 id="home-companion-title"><Icon name="icon-heart" /> 호봉이와 함께하는 생활</h2>
      <p class="cap muted">
        <span>함께한 교감 {life.value.days.length}일</span>{#if savedToday}
          · 오늘 기록 완료{/if}
      </p>
    </div>
    <div class="care-actions">
      <button
        type="button"
        class="btn primary"
        bind:this={careButton}
        onclick={() => (savedToday ? album?.showCare() : recordCare())}
      >
        {savedToday ? '오늘의 추억 보기' : '오늘의 교감 남기기'}
      </button>
      <button type="button" class="btn" onclick={onlife}>나의 생활 성장</button>
    </div>
  </div>
  {#if careReply && replyDay === clock.today}
    <p class="cap reply" role="status">{careReply}</p>
  {:else if life.status === 'saved'}
    <p class="cap reply">{welcome}</p>
  {/if}
  {#if !savedToday}
    <details class="stack">
      <summary>오늘 다른 추억 남기기</summary>
      <p class="cap muted">교감은 하루에 한 번만 기록돼요. 마음에 드는 활동을 골라요.</p>
      <div class="care-actions">
        {#each activities as activity (activity.action)}
          <button type="button" class="btn" onclick={() => recordCare(activity.action)}>
            {activity.label}
          </button>
        {/each}
      </div>
    </details>
  {/if}
  <div class="companion-details">
    <PlayStylePanel compact />
    <LifeAlbumPanel
      bind:this={album}
      civil={{
        hireDate: view.profile.hireDate,
        rankDate: view.profile.rankDate,
        retirementDate: view.retireDate,
        leaves: view.data.leave.records,
      }}
    />
  </div>
</section>

<style>
  .companion-tools {
    margin: 0 0 12px;
    padding: 12px;
    background: var(--panel);
    box-shadow: var(--frame);
  }
  .companion-head,
  .care-actions,
  h2 {
    display: flex;
    align-items: center;
    gap: 9px;
    flex-wrap: wrap;
  }
  .companion-head {
    justify-content: space-between;
  }
  .companion-details {
    display: grid;
    gap: 0 15px;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    border-top: 2px solid var(--shadow);
    margin-top: 12px;
    font-family: var(--font-cap);
    font-size: 12px;
  }
  .companion-details :global(details[open]) {
    grid-column: 1 / -1;
  }
  .reply {
    margin-top: 9px;
    color: var(--good);
  }
</style>
