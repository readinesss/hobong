<script lang="ts">
  import { onMount } from 'svelte';
  import { env } from '../../lib/fx/core.ts';
  import type { Look } from '../../lib/character/look.ts';
  import { poseOf } from '../../lib/character/draw.ts';
  import { characterRules } from '../../lib/character/rules.ts';
  import { WORLD_HEIGHT, WORLD_WIDTH, type Point } from '../../lib/game/world.ts';
  import type { Season, WorldLife } from '../../lib/game/world-life.ts';
  import { worldBlocks } from '../../lib/game/world-voxel.ts';
  import { landscapeBlocks } from '../../lib/game/world-landscape.ts';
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
    residentPoint: Point;
  }
  let {
    look,
    point,
    season,
    living,
    night,
    flying,
    resting,
    yaw,
    zoom,
    altitude,
    residentPoint,
  }: Props = $props();
  let canvas = $state<HTMLCanvasElement>();
  let renderer = $state<WorldRenderer | null>(null);
  let fallback = $state(false);
  let visible = $state(true);
  const terrain = $derived(
    meshBlocks([...landscapeBlocks(season), ...worldBlocks(season, living, residentPoint)]),
  );
  const companion = $derived.by(() => {
    const pose = poseOf(look, { plain: true, smile: resting });
    return meshBlocks(pose ? companionBlocks(pose, characterRules.palette) : []);
  });

  let displayed: Point | undefined;
  let height = 0;
  let cameraYaw = Math.PI / 4;
  let heading = Math.PI / 4;
  let cameraDistance = 8.8;
  let lastFrame = 0;
  let previousGoal: Point | undefined;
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
    displayed ??= goal;
    const dx = goal.x - (previousGoal?.x ?? goal.x);
    const dy = goal.y - (previousGoal?.y ?? goal.y);
    const moved = Math.hypot(dx, dy) > 0.005;
    previousGoal = goal;
    const wanted = ((yaw % 4) * Math.PI) / 2 + Math.PI / 4;
    const facing = moved ? Math.atan2(dx, dy) : heading;
    const targetHeight = flying ? altitude : 0.04;
    const distance = zoom === 1 ? 34 : flying ? 10.3 : 8.8;
    const dark = night;
    const inFlight = flying;
    const overview = zoom === 1;
    const reduced = env.reduced || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    function angleStep(from: number, to: number, t: number) {
      return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * t;
    }
    function draw(now: number) {
      if (!engine || document.hidden || !displayed) return;
      const dt = Math.max(0.016, Math.min(0.08, (now - lastFrame) / 1000));
      lastFrame = now;
      const t = reduced ? 1 : 1 - Math.exp(-dt * 14);
      const x = displayed.x + (goal.x - displayed.x) * t;
      const y = displayed.y + (goal.y - displayed.y) * t;
      displayed = { x, y };
      height += (targetHeight - height) * t;
      cameraYaw = angleStep(cameraYaw, wanted, t);
      heading = angleStep(heading, facing, t);
      cameraDistance += (distance - cameraDistance) * t;
      const moving = Math.hypot(goal.x - x, goal.y - y) > 0.015;
      engine.draw(
        {
          x: overview ? WORLD_WIDTH / 2 : x + 0.5,
          y: overview ? WORLD_HEIGHT / 2 : y + 0.5,
          z: overview ? 0 : height * 0.65 + 0.15,
          yaw: cameraYaw,
          distance: cameraDistance,
          pitch: inFlight ? 0.7 : 0.79,
        },
        {
          x: x + 0.5,
          y: y + 0.5,
          z: height,
          flying: inFlight && !reduced,
          moving: moving && !reduced,
          phase: now / 1000,
          heading,
        },
        dark,
      );
      const unsettled =
        moving ||
        Math.abs(height - targetHeight) > 0.01 ||
        Math.abs(cameraDistance - distance) > 0.02 ||
        Math.abs(Math.sin((cameraYaw - wanted) / 2)) > 0.005 ||
        Math.abs(Math.sin((heading - facing) / 2)) > 0.005;
      if (!reduced && (unsettled || inFlight)) frame = requestAnimationFrame(draw);
    }
    draw(performance.now());
    return () => cancelAnimationFrame(frame);
  });
</script>

{#if fallback}
  <WorldVoxelScene
    {look}
    {point}
    {season}
    {living}
    {night}
    {flying}
    {resting}
    {yaw}
    {zoom}
    {residentPoint}
  />
{:else}
  <canvas
    bind:this={canvas}
    width="960"
    height="576"
    class:night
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
    background:
      radial-gradient(ellipse at 21% 19%, #fff4d6aa 0%, transparent 19%),
      linear-gradient(#86b7d3, #d9e8d8 75%, #c8dbc1);
  }
  canvas.night {
    background:
      radial-gradient(circle at 18% 14%, #e8ebd4 0 1.8%, transparent 2%),
      linear-gradient(#172642, #516c87);
  }
</style>
