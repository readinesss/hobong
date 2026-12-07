<script lang="ts">
  import { MAX_ALTITUDE } from '../core/world-flight.ts';
  import { skyBand } from '../render/atmosphere.ts';
  let {
    altitude,
    target,
    landing,
    onaltitude,
  }: {
    altitude: number;
    target: number | null;
    landing: boolean;
    onaltitude: (value: number) => void;
  } = $props();
  function altitudeKey(event: KeyboardEvent) {
    if (landing) return;
    const current = target ?? altitude;
    let next: number;
    if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = MAX_ALTITUDE;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowRight') next = current + 0.5;
    else if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') next = current - 0.5;
    else return;
    event.preventDefault();
    onaltitude(Math.max(0, Math.min(MAX_ALTITUDE, next)));
  }
</script>

<div class="altitude-row">
  <strong>{altitude.toFixed(1)} / {MAX_ALTITUDE}m</strong>
  <span class="air-band">{landing ? '활공 착륙 중' : skyBand(altitude)}</span>
  <div class="altitude-track">
    <input
      type="range"
      aria-label="목표 고도"
      min="0"
      max={MAX_ALTITUDE}
      step="0.5"
      disabled={landing}
      value={target ?? altitude}
      oninput={(event) => onaltitude(Number(event.currentTarget.value))}
      onkeydown={altitudeKey}
    />
    <span>▲ 상승 · ▼ 착륙</span>
  </div>
</div>

<style>
  .altitude-row {
    display: grid;
    justify-items: end;
    gap: 3px;
    color: white;
    text-shadow: 0 1px 4px #19352f;
    font-size: 12px;
  }
  .air-band {
    font-size: 11px;
  }
  .altitude-track {
    display: grid;
    justify-items: center;
    gap: 3px;
    padding: 6px;
    border: 1px solid #ffffff65;
    border-radius: 14px;
    background: #203e38c9;
  }
  input {
    writing-mode: vertical-lr;
    direction: rtl;
    width: 32px;
    height: clamp(74px, 16vh, 140px);
    accent-color: #c6e9ff;
    touch-action: none;
  }
  .altitude-track span {
    font-size: 9px;
  }
  @media (orientation: landscape) and (max-height: 600px) {
    input {
      writing-mode: horizontal-tb;
      direction: ltr;
      width: 106px;
      height: 30px;
    }
  }
</style>
