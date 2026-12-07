<script lang="ts">
  import { onMount } from 'svelte';
  import {
    REGIONS,
    REGION_EVENT,
    REGION_KEY,
    nearestRegion,
    readRegion,
    saveRegion,
    regionOf,
    type RegionId,
    type RegionPreference,
  } from './region.ts';
  let { firstOnly = false }: { firstOnly?: boolean } = $props();
  let current = $state<RegionPreference | null>(null);
  let selected = $state<RegionId>('seoul');
  let weather = $state(false);
  let online = $state(false);
  let pending = $state(false);
  let notice = $state('');
  let sequence = 0;
  let choosing = $state(false);
  function sync() {
    current = readRegion();
    selected = current?.region ?? 'seoul';
    weather = current?.weather ?? false;
  }
  onMount(() => {
    online = document.documentElement.dataset.liveWeather === 'true';
    sync();
    window.addEventListener(REGION_EVENT, sync);
    function storage(event: StorageEvent) {
      if (event.key === REGION_KEY || event.key === null) sync();
    }
    window.addEventListener('storage', storage);
    return () => {
      sequence += 1;
      window.removeEventListener(REGION_EVENT, sync);
      window.removeEventListener('storage', storage);
    };
  });
  function commit(id: RegionId, mode: RegionPreference['mode']) {
    sequence += 1;
    pending = false;
    choosing = false;
    const saved = saveRegion({ version: 1, region: id, mode, weather: online && weather });
    notice = saved ? '플레이 지역을 설정했어요.' : '이 탭에서만 설정을 기억해요.';
  }
  function device() {
    if (pending) return;
    if (!navigator.geolocation) {
      notice = '이 환경에서는 위치 권한을 사용할 수 없어요. 지역을 직접 골라 주세요.';
      return;
    }
    const request = ++sequence;
    pending = true;
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (request !== sequence) return;
        const region = nearestRegion(coords.latitude, coords.longitude);
        pending = false;
        if (region) {
          selected = region.id;
          choosing = true;
          notice = '가까운 대표 지역을 찾았어요. 확인 후 적용해 주세요.';
        } else notice = '한국의 대표 지역을 직접 골라 주세요.';
      },
      () => {
        if (request !== sequence) return;
        pending = false;
        notice = '위치를 사용할 수 없어요. 지역을 직접 선택해도 모든 게임 기능을 이용할 수 있어요.';
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 0 },
    );
  }
  function revoke() {
    sequence += 1;
    pending = false;
    choosing = false;
    saveRegion(null);
    notice = '위치 설정을 삭제했어요. 브라우저의 위치 권한은 사이트 설정에서 철회할 수 있어요.';
  }
</script>

{#if !firstOnly || !current}
  <section class="well stack" aria-label="플레이 지역 및 위치정보 설정">
    <strong>호봉월드 · 플레이 지역</strong>
    <p class="cap">
      날씨와 해·달의 위치, 지역별 탐험을 위해 플레이 지역을 설정해요. 위치정보 사용은 선택
      사항이에요.
    </p>
    <p class="cap muted">
      위치 허용을 누르면 기기 위치를 한 번 확인해 가까운 대표 지역을 추천해요. 정확한 좌표는
      저장하거나 외부에 보내지 않고 지역만 이 기기에 기억해요. 직접 선택해도 동일하게 플레이할 수
      있어요.
    </p>
    {#if current}<p class="cap">
        현재: {regionOf(current.region)?.name} · {current.mode === 'device'
          ? '위치 추천'
          : '직접 선택'}
      </p>{/if}
    <label class="stack">
      플레이 지역
      <select
        class="input"
        aria-label="플레이 지역"
        bind:value={selected}
        onchange={() => {
          choosing = false;
        }}
      >
        {#each REGIONS as region (region.id)}
          <option value={region.id}>{region.name}</option>
        {/each}
      </select>
    </label>
    {#if online}
      <label class="row">
        <input type="checkbox" bind:checked={weather} />
        실시간 날씨 연동 (선택)
      </label>
      <p class="cap muted">
        선택한 지역의 공개 대표 좌표를 Open-Meteo에 보내 날씨를 조회해요. 연결 시 IP는 서비스에
        전달될 수 있어요. 원하지 않으면 끌 수 있어요.
      </p>
    {:else}
      <p class="cap muted">오프라인판은 외부 날씨 조회를 하지 않아요.</p>
    {/if}
    <div class="btn-row wrap">
      <button type="button" class="btn" disabled={pending} onclick={device}>
        {pending ? '위치 확인 중…' : '위치 사용 허용'}
      </button>
      <button
        type="button"
        class="btn primary"
        onclick={() => commit(selected, choosing ? 'device' : 'manual')}
      >
        {choosing ? '추천 지역 적용' : '선택한 지역으로 플레이'}
      </button>
      {#if current}<button type="button" class="btn small" onclick={revoke}>
          지역 설정 삭제
        </button>{/if}
    </div>
    <p class="cap" role="status">{notice}</p>
  </section>
{/if}
