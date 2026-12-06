<script lang="ts">
  import { MAX_ALTITUDE } from '../core/world-flight.ts';
  import { skyBand } from '../render/atmosphere.ts';
  let {
    altitude,
    onpress,
    onrelease,
    onstep,
  }: {
    altitude: number;
    onpress: (event: PointerEvent, sign: number) => void;
    onrelease: (event: PointerEvent) => void;
    onstep: (sign: number) => void;
  } = $props();

  const controls = [
    { label: '상승 (R)', sign: 1 },
    { label: '하강 (V)', sign: -1 },
  ] as const;
</script>

<div class="row wrap altitude-row">
  <strong>고도 {altitude.toFixed(1)} / {MAX_ALTITUDE}m</strong>
  <span class="air-band">{skyBand(altitude)}</span>
  <progress aria-label="비행 고도" value={altitude} max={MAX_ALTITUDE}></progress>
  {#each controls as control (control.sign)}
    <button
      type="button"
      class="btn"
      onpointerdown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        onpress(event, control.sign);
      }}
      onpointerup={onrelease}
      onpointercancel={onrelease}
      onlostpointercapture={onrelease}
      onclick={(event) => {
        if (event.detail === 0) onstep(control.sign);
      }}
    >
      {control.label}
    </button>
  {/each}
</div>

<style>
  .altitude-row {
    flex-direction: column;
    align-items: flex-end;
    color: white;
    text-shadow: 0 1px 4px #19352f;
  }
  .air-band {
    font-size: 0.8rem;
  }
  progress {
    width: 84px;
    height: 5px;
    accent-color: #c6e9ff;
  }
  .altitude-row .btn {
    min-height: 44px;
    touch-action: none;
  }
  @media (orientation: landscape) and (max-height: 600px) {
    .altitude-row {
      flex-direction: row;
    }
  }
</style>
