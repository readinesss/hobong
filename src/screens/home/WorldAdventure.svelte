<script lang="ts">
  import {
    ADVENTURE_ITEMS,
    type AdventureItem,
    type GearSlot,
    type Inventory,
  } from '../../world/core/inventory.ts';
  import { WORLD_PLACES } from '../../world/content/index.ts';

  let {
    inventory,
    place,
    writable,
    ondiscover,
    onequip,
    ontravel,
    canTravel,
  }: {
    inventory: Inventory;
    place: string | null;
    writable: boolean;
    ondiscover: (id: string, trace: number[]) => Promise<boolean>;
    onequip: (slot: GearSlot, id: string | null) => Promise<boolean>;
    ontravel: (place: string) => void;
    canTravel: boolean;
  } = $props();
  let hunting = $state<AdventureItem | null>(null);
  let trace = $state<number[]>([]);
  let busy = $state(false);
  let feedback = $state('');
  const available = $derived(
    ADVENTURE_ITEMS.filter((item) => item.place === place && !inventory.owned.includes(item.id)),
  );
  const owned = $derived(ADVENTURE_ITEMS.filter((item) => inventory.owned.includes(item.id)));
  const missing = $derived(ADVENTURE_ITEMS.filter((item) => !inventory.owned.includes(item.id)));
  const placeName = (id: string) => WORLD_PLACES.find((p) => p.id === id)?.name;
  $effect(() => {
    if (hunting && (hunting.place !== place || inventory.owned.includes(hunting.id))) {
      hunting = null;
      trace = [];
    }
  });

  async function claim(item: AdventureItem, steps: number[]) {
    if (busy || !writable || place !== item.place) return;
    busy = true;
    try {
      const ok = await ondiscover(item.id, steps);
      feedback = ok ? item.name + '을 가방에 넣었어요!' : '수집하지 못했어요. 다시 시도해 주세요.';
      hunting = null;
      trace = [];
    } finally {
      busy = false;
    }
  }
  async function choose(cell: number) {
    const item = hunting;
    if (busy || !writable || !item?.trail || place !== item.place) return;
    if (cell !== item.trail[trace.length]) {
      feedback = '빛 정령이 다른 곳에 있어요. 반짝이는 칸을 찾아봐요.';
      return;
    }
    trace = [...trace, cell];
    if (trace.length === item.trail.length) await claim(item, trace);
    else feedback = '정령이 다른 칸으로 이동했어요!';
  }
  async function change(slot: GearSlot, id: string | null) {
    if (busy || !writable) return;
    busy = true;
    try {
      feedback = (await onequip(slot, id))
        ? id
          ? '장착했어요! 같은 브라우저의 호봉이 키우기에도 적용돼요.'
          : '장식을 해제했어요. 원래 꾸미기로 돌아가요.'
        : '장착 상태를 바꾸지 못했어요.';
    } finally {
      busy = false;
    }
  }
</script>

<section class="well stack" aria-label="탐험과 인벤토리">
  <div class="row wrap">
    <strong>🎒 인벤토리</strong>
    <span class="tag">{owned.length}/{ADVENTURE_ITEMS.length} 수집</span>
  </div>
  <p class="cap muted">
    여행에서 발견한 물건과 빛 정령의 보상을 모아요. 장식품은 머리와 가슴에 하나씩 착용할 수 있어요.
  </p>
  {#if available.length}
    <strong>이곳에서 발견할 수 있어요</strong>
    {#each available as item (item.id)}
      <button
        type="button"
        class="btn"
        disabled={busy || !writable}
        onclick={() => {
          if (item.kind === 'gather') void claim(item, []);
          else {
            hunting = item;
            trace = [];
            feedback = '빛 정령을 따라가 봐요!';
          }
        }}
      >
        {item.mark}
        {item.kind === 'gather' ? '채집' : '사냥'} · {item.name}
      </button>
    {/each}
  {:else if !missing.length}
    <p class="cap">모든 수집품을 발견했어요! 우리 여행의 추억을 다시 만나 보세요.</p>
  {:else}
    <p class="cap muted">아직 발견하지 못한 장소를 찾아가 보세요.</p>
  {/if}
  {#if hunting?.trail}
    <div class="hunt stack">
      <strong>빛 정령 사냥 · {trace.length}/{hunting.trail.length}</strong>
      <p class="cap">빛 정령이 있는 칸을 눌러 추적해요. 시간 제한이나 실패 벌칙은 없어요.</p>
      <div class="hunt-grid" role="group" aria-label="빛 정령 추적 칸">
        {#each Array.from({ length: 9 }, (_, i) => i) as cell (cell)}
          {@const lit = hunting?.trail?.[trace.length] === cell}
          <button
            type="button"
            class="btn"
            class:lit
            disabled={busy || !writable}
            aria-label={lit ? '빛 정령 ' + (cell + 1) + '번 칸' : '빈 ' + (cell + 1) + '번 칸'}
            onclick={() => choose(cell)}
          >
            {lit ? '✦' : '·'}
          </button>
        {/each}
      </div>
      <button type="button" class="btn" disabled={busy} onclick={() => (hunting = null)}>
        사냥 그만두기
      </button>
    </div>
  {/if}
  <div class="bag-grid">
    {#each owned as item (item.id)}
      <div class="bag-item stack">
        <strong>{item.mark} {item.name}</strong>
        <span class="cap">{item.desc}</span>
        {#if item.slot}
          {@const slot = item.slot}
          {@const equipped = inventory.equipped[slot] === item.id}
          <button
            type="button"
            class="btn"
            aria-pressed={equipped}
            disabled={busy || !writable}
            onclick={() => change(slot, equipped ? null : item.id)}
          >
            {equipped ? '장착 해제' : '장착하기'} · {item.name}
          </button>
        {:else}
          <span class="cap muted">수집품</span>
        {/if}
      </div>
    {/each}
  </div>
  {#if !owned.length}<p class="cap">가방이 비어 있어요. 주변을 탐험해 보세요!</p>{/if}
  {#if missing.length}
    <details>
      <summary>미발견 수집품 힌트</summary>
      <ul>
        {#each missing as item (item.id)}
          <li>
            <span>{item.mark} {item.name} · {placeName(item.place)}</span>
            {#if canTravel && item.place !== place}
              <button
                type="button"
                class="btn"
                aria-label={item.name + ' 길 안내'}
                onclick={() => ontravel(item.place)}
              >
                길 안내
              </button>
            {/if}
          </li>
        {/each}
      </ul>
    </details>
  {/if}
  <p class="cap" role="status">{feedback}</p>
</section>

<style>
  .bag-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 150px), 1fr));
    gap: 8px;
  }
  .bag-item {
    padding: 10px;
    border: 1px solid currentColor;
    border-radius: 8px;
  }
  .hunt-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(44px, 1fr));
    gap: 6px;
  }
  .hunt-grid button {
    min-height: 48px;
    font-size: 1.4rem;
  }
  .hunt-grid .lit {
    outline: 2px solid currentColor;
    background: #ffe7a2;
    color: #624100;
  }
</style>
