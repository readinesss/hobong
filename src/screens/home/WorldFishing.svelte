<script lang="ts">
  import { onMount } from 'svelte';
  let {
    count,
    available,
    disabled = false,
    oncatch,
  }: {
    count: number;
    available: number;
    disabled?: boolean;
    oncatch: () => Promise<string>;
  } = $props();
  let phase = $state<'ready' | 'waiting' | 'bite' | 'saving'>('ready');
  let timer: ReturnType<typeof setTimeout> | undefined;
  let line = $state('물가에서 천천히 낚시해요.');

  function cancel() {
    clearTimeout(timer);
    timer = undefined;
    phase = 'ready';
    line = '낚싯대를 거뒀어요. 언제든 다시 시작할 수 있어요.';
  }
  // A storage refresh can exhaust this habitat while a cast is in progress.
  $effect(() => {
    if ((phase === 'waiting' || phase === 'bite') && (disabled || available === 0)) {
      cancel();
      line = disabled
        ? '기록을 저장할 수 없어 낚싯대를 거뒀어요.'
        : '이곳의 물고기는 이미 모두 기록했어요.';
    }
  });
  onMount(() => {
    function pause() {
      if (document.hidden && (phase === 'waiting' || phase === 'bite')) cancel();
    }
    document.addEventListener('visibilitychange', pause);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', pause);
    };
  });
  function cast() {
    if (disabled || phase !== 'ready' || available === 0) return;
    phase = 'waiting';
    line = '찌가 물 위에 떠 있어요. 잠시 기다려 볼까요?';
    timer = setTimeout(() => {
      phase = 'bite';
      line = '물고기가 왔어요! 천천히 낚싯줄을 감아 보세요.';
    }, 1700);
  }
  async function reel() {
    if (phase !== 'bite' || disabled || available === 0) return;
    phase = 'saving';
    try {
      line = await oncatch();
    } catch {
      line = '기록을 남기지 못했어요. 다시 시도해 주세요.';
    } finally {
      phase = 'ready';
    }
  }
</script>

<section class="fishing stack" aria-label="강변 낚시">
  <div class="row wrap">
    <strong>강변 낚시</strong>
    <span class="tag">물고기 도감 {count}/3</span>
  </div>
  <div
    class="pond"
    class:waiting={phase === 'waiting'}
    class:bite={phase === 'bite'}
    aria-hidden="true"
  >
    <span class="ripple"></span>
    <span class="float"></span>
  </div>
  <p class="cap" role="status">{line}</p>
  {#if phase === 'ready'}
    {#if available === 0 && count < 3}
      <p class="cap">이곳의 물고기는 모두 만났어요. 다른 물가도 찾아가 보세요.</p>
    {/if}
    <button type="button" class="btn primary" disabled={disabled || available === 0} onclick={cast}>
      {count >= 3 ? '도감 완성' : available === 0 ? '이곳 관찰 완료' : '낚시하기 · 찌 던지기'}
    </button>
  {:else if phase === 'saving'}
    <p class="cap">관찰 기록을 저장하고 있어요.</p>
  {:else}
    <div class="btn-row wrap">
      <button
        type="button"
        class="btn primary"
        disabled={phase !== 'bite' || disabled || available === 0}
        onclick={reel}
      >
        낚싯줄 감기
      </button>
      <button type="button" class="btn" onclick={cancel}>낚시 그만하기</button>
    </div>
  {/if}
</section>

<style>
  .fishing {
    padding: 12px;
    border: 1px solid var(--line);
    background: var(--panel);
  }
  .pond {
    position: relative;
    display: grid;
    place-items: center;
    height: 90px;
    overflow: hidden;
    background: linear-gradient(150deg, #9ad4d9, #518fae);
  }
  .ripple {
    width: 70px;
    height: 24px;
    border: 2px solid #e6f2e9;
    border-radius: 50%;
    opacity: 0;
  }
  .float {
    position: absolute;
    width: 11px;
    height: 20px;
    background: linear-gradient(#eaa48a 0 50%, #f9ebc4 50%);
    border: 1px solid #875a54;
    border-radius: 50%;
    opacity: 0;
  }
  .waiting .float,
  .bite .float,
  .waiting .ripple,
  .bite .ripple {
    opacity: 1;
  }
  .bite .float {
    transform: translateY(6px);
  }
  .bite .ripple {
    width: 100px;
    border-width: 4px;
  }
</style>
