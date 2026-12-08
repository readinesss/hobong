<script lang="ts">
  import { MAX_ALTITUDE } from '../core/world-flight.ts';
  import { skyBand } from '../render/atmosphere.ts';
  import type { FlightReadout } from '../core/flight-instruments.ts';
  let {
    altitude,
    target,
    hold,
    readout,
    landing,
    onaltitude,
    onlevel,
    oncamera,
  }: {
    altitude: number;
    target: number | null;
    hold: boolean;
    readout: FlightReadout;
    landing: boolean;
    onaltitude: (value: number) => void;
    onlevel: () => void;
    oncamera: () => void;
  } = $props();
  const motion = $derived(readout.vertical > 0 ? '상승' : readout.vertical < 0 ? '하강' : '수평');
  const cruiseMode = $derived(hold ? '고도 유지' : '카메라 연동');
  const mode = $derived(landing ? '착륙 중' : target !== null ? '목표 고도 이동' : cruiseMode);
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
  <div class="attitude" data-testid="flight-attitude" data-rate={readout.vertical} data-mode={mode}>
    <svg viewBox="0 0 80 80" aria-hidden="true">
      <g transform={`rotate(${-readout.bank} 40 40)`}>
        <g transform={`translate(0 ${Math.max(-28, Math.min(28, readout.pitch * 0.65))})`}>
          <path fill="#4e94c8" d="M-40 -80H120V40H-40Z" />
          <path fill="#94714b" d="M-40 40H120V160H-40Z" />
          <path stroke="white" fill="none" d="M-40 40H120M30 28H50M30 52H50M35 16H45M35 64H45" />
        </g>
      </g>
      <path stroke="#ffdc75" stroke-width="2.5" fill="none" d="M12 40H30L35 45H45L50 40H68" />
      <path fill="white" d="M40 3L36 9H44Z" />
    </svg>
    <span>{motion} · {readout.vertical > 0 ? '+' : ''}{readout.vertical.toFixed(1)}m/s</span>
    <span>경로 {readout.pitch}° · 기울기 {readout.bank}°</span>
  </div>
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
    <span>▲ 상승 · ▼ 하강</span>
    <button
      type="button"
      disabled={landing}
      aria-pressed={hold && target === null}
      onclick={onlevel}
    >
      수평 유지
    </button>
    {#if hold}
      <button type="button" disabled={landing} onclick={oncamera}>카메라 연동</button>
    {/if}
    <span>{mode}</span>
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
  .attitude {
    display: grid;
    justify-items: center;
    gap: 2px;
    font-size: 10px;
    padding: 4px 6px;
    border-radius: 12px;
    background: #203e38df;
  }
  .attitude svg {
    width: 72px;
    height: 72px;
    border: 2px solid #e5f3f7;
    border-radius: 50%;
    overflow: hidden;
  }
  .altitude-track button {
    min-height: 44px;
    padding: 4px 8px;
    border: 1px solid #ffffff80;
    border-radius: 10px;
    color: white;
    background: #203e38;
    font-size: 11px;
    touch-action: manipulation;
  }
  .altitude-track button[aria-pressed='true'] {
    color: #123c32;
    background: #bcebcf;
  }
  @media (orientation: landscape) and (max-height: 600px) {
    .altitude-row {
      grid-template-columns: auto auto;
      align-items: end;
      justify-items: center;
    }
    .altitude-row > strong,
    .air-band {
      grid-column: 1 / -1;
    }
    input {
      writing-mode: horizontal-tb;
      direction: ltr;
      width: 106px;
      height: 30px;
    }
  }
</style>
