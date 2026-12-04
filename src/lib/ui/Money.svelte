<script lang="ts">
  import { app } from '../app/state.svelte.ts';
  import { formatWon, formatWonShort, MASKED_WON } from '../app/format.ts';

  interface Props {
    value: number | null;
    precision?: number;
    /** 큰 금액을 '억·만' 단위로 줄여 쓴다 */
    short?: boolean;
    /** 앞에 붙일 부호(+ 등) */
    sign?: string;
    /** '약'을 붙인다 */
    approx?: boolean;
  }

  let { value, short = false, sign = '', approx = false, precision }: Props = $props();
  let revealed = $state(false);
  const hidden = $derived((app.data?.settings.hideAmounts ?? true) && !revealed);
  $effect(() => {
    void app.data?.settings.hideAmounts;
    revealed = false;
  });
  const text = $derived(
    value === null
      ? '미확인'
      : `${approx ? '약 ' : ''}${sign}${precision !== undefined ? value.toLocaleString('ko-KR', { maximumFractionDigits: precision }) + '원' : short ? formatWonShort(value) : formatWon(value)}`,
  );
</script>

{#if value === null}
  <span class="num">미확인</span>
{:else if hidden}
  <button
    type="button"
    class="num masked money-mask"
    aria-label="금액 가려짐, 클릭하면 금액 보기"
    title="클릭하면 금액이 보여요"
    data-tip="클릭하면 금액이 보여요"
    onclick={() => (revealed = true)}
  >
    {MASKED_WON}
  </button>
{:else}
  {#if revealed && (app.data?.settings.hideAmounts ?? true)}
    <button
      type="button"
      class="num money-mask"
      title="클릭하면 다시 가려요"
      onclick={() => (revealed = false)}
    >
      {text}
    </button>
  {:else}
    <span class="num">{text}</span>
  {/if}
{/if}

<style>
  .money-mask {
    font: inherit;
    color: inherit;
    background: transparent;
    border: 0;
    padding: 0;
    min-height: 44px;
    cursor: pointer;
    text-decoration: underline dotted;
    text-underline-offset: 4px;
  }
  .masked {
    color: var(--ink-2);
    letter-spacing: 0;
  }
</style>
