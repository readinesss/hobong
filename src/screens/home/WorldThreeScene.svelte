<script lang="ts">
  import { onMount } from 'svelte';
  import { env } from '../../lib/fx/core.ts';
  import type { Look } from '../../lib/character/look.ts';
  import { poseOf } from '../../lib/character/draw.ts';
  import { characterRules } from '../../lib/character/rules.ts';
  import { WORLD_HEIGHT, WORLD_WIDTH, type Point } from '../../lib/game/world.ts';
  import type { Season, WorldLife } from '../../lib/game/world-life.ts';
  import { worldBlocks } from '../../lib/game/world-voxel.ts';
  import { companionBlocks, meshBlocks } from '../../lib/game/world-mesh.ts';
  import { createWorldRenderer, type WorldRenderer } from '../../lib/game/world-webgl.ts';
  import WorldVoxelScene from './WorldVoxelScene.svelte';

  interface Props {
    look: Look;
    point: Point;
    season: Season;
    living: WorldLife | null;
    night: boolean;
    flying: boolean;
    resting: boolean;
    yaw: number;
    zoom: number;
    altitude: number;
  }
  let { look, point, season, living, night, flying, resting, yaw, zoom, altitude }: Props =
    $props();
  let canvas = $state<HTMLCanvasElement>();
  let renderer = $state<WorldRenderer | null>(null);
  let fallback = $state(false);
  let visible = $state(true);
  const terrain = $derived(meshBlocks(worldBlocks(season, living)));
  const companion = $derived.by(() => {
    const pose = poseOf(look, { plain: true, smile: resting });
    return meshBlocks(pose ? companionBlocks(pose, characterRules.palette) : []);
  });

  let displayed: Point | undefined;
  let height = 0;
  let cameraYaw = Math.PI / 4;
  let uploadedTerrain: Float32Array | undefined;
  let uploadedCompanion: Float32Array | undefined;

  onMount(() => {
    let active: WorldRenderer | null = null;
    const element = canvas;
    function lose() {
      fallback = true;
      renderer = null;
    }
    function visibility() {
      visible = !document.hidden;
    }
    document.addEventListener('visibilitychange', visibility);
    visibility();
    try {
      if (element) active = createWorldRenderer(element);
      renderer = active;
      if (!active) fallback = true;
    } catch {
      fallback = true;
    }
    element?.addEventListener('webglcontextlost', lose);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      element?.removeEventListener('webglcontextlost', lose);
      active?.dispose();
    };
  });

  $effect(() => {
    const engine = renderer;
    if (!engine || !visible) return;
    if (uploadedTerrain !== terrain) {
      engine.terrain(terrain);
      uploadedTerrain = terrain;
    }
    if (uploadedCompanion !== companion) {
      engine.companion(companion);
      uploadedCompanion = companion;
    }
    const goal = { x: point.x, y: point.y };
    const origin = displayed ?? goal;
    const originalHeight = height;
    const targetHeight = flying ? altitude : 0.12;
    const fromYaw = cameraYaw;
    const wanted = ((yaw % 4) * Math.PI) / 2 + Math.PI / 4;
    const deltaYaw = Math.atan2(Math.sin(wanted - fromYaw), Math.cos(wanted - fromYaw));
    const distance = zoom === 1 ? 34 : 10.5;
    const dark = night;
    const inFlight = flying;
    const reduced = env.reduced || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = performance.now();
    let frame = 0;
    let lastDraw = -1000;
    function draw(now: number) {
      if (!engine || document.hidden) return;
      if (now - lastDraw < 30) {
        frame = requestAnimationFrame(draw);
        return;
      }
      lastDraw = now;
      const elapsed = reduced ? 1 : Math.min(1, (now - start) / 210);
      const t = elapsed * elapsed * (3 - 2 * elapsed);
      const x = origin.x + (goal.x - origin.x) * t;
      const y = origin.y + (goal.y - origin.y) * t;
      displayed = { x, y };
      height = originalHeight + (targetHeight - originalHeight) * t;
      cameraYaw = fromYaw + deltaYaw * t;
      engine.draw(
        {
          x: zoom === 1 ? WORLD_WIDTH / 2 : x + 0.5,
          y: zoom === 1 ? WORLD_HEIGHT / 2 : y + 0.5,
          z: zoom === 1 ? 0 : height * 0.45,
          yaw: cameraYaw,
          distance,
        },
        {
          x: x + 0.5,
          y: y + 0.5,
          z: height,
          flying: inFlight && !reduced,
          phase: now / 1000,
        },
        dark,
      );
      if (!reduced && (elapsed < 1 || inFlight)) frame = requestAnimationFrame(draw);
    }
    draw(start);
    return () => cancelAnimationFrame(frame);
  });
</script>

{#if fallback}
  <WorldVoxelScene {look} {point} {season} {living} {night} {flying} {resting} {yaw} {zoom} />
{:else}
  <canvas
    bind:this={canvas}
    width="960"
    height="576"
    data-renderer={renderer ? 'webgl' : 'loading'}
    aria-hidden="true"
  ></canvas>
{/if}

<style>
  canvas {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
</style>
