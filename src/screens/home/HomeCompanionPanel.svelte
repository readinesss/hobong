<script lang="ts">
  import { clock } from '../../lib/app/clock.svelte.ts';
  import { life } from '../../lib/app/life.svelte.ts';
  import { prefs } from '../../lib/app/prefs.svelte.ts';
  import { view } from '../../lib/app/view.svelte.ts';
  import { mainPlayStyle } from '../../lib/character/family-profile.ts';
  import { playReply } from '../../lib/character/play-style.ts';
  import { bond } from '../../lib/character/life.ts';
  import PlayStylePanel from './PlayStylePanel.svelte';
  import LifeAlbumPanel from './LifeAlbumPanel.svelte';

  let careReply = $state('');
  const style = $derived(
    mainPlayStyle(
      prefs.value.nest?.playStyle,
      prefs.value.nest?.followMemory,
      life.value.memories,
      clock.today,
    ),
  );
  function recordCare() {
    life.load();
    if (life.status !== 'saved') {
      careReply = '생활 기록의 저장 상태를 먼저 확인해 주세요.';
      return;
    }
    const before = life.value;
    const next = bond(before, clock.today, 'care');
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
    careReply = style ? playReply(style, 'care') : '오늘의 따뜻한 추억을 남겼어요!';
  }
</script>

<section class="stack wide companion-tools" aria-label="호봉이와 함께하는 생활">
  <h2>호봉이와 함께하는 생활</h2>
  <div class="row wrap">
    <button type="button" class="btn small" onclick={recordCare}>오늘의 교감 남기기</button>
    <span class="cap">함께한 교감 {life.value.days.length}일</span>
  </div>
  {#if careReply}<p class="cap" role="status">{careReply}</p>{/if}
  <PlayStylePanel compact />
  <LifeAlbumPanel
    civil={{
      hireDate: view.profile.hireDate,
      rankDate: view.profile.rankDate,
      retirementDate: view.retireDate,
      leaves: view.data.leave.records,
    }}
  />
</section>

<style>
  .companion-tools {
    margin-top: 12px;
    padding: 12px;
    background: var(--input);
    box-shadow: var(--frame);
  }
  h2 {
    font-size: inherit;
    margin: 0;
  }
</style>
