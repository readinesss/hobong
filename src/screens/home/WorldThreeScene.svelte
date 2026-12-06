<script lang="ts">
  import { onMount } from 'svelte';
  import {
    createAdaptiveQuality,
    renderSize,
    type QualityMode,
    type QualityTier,
  } from '../../world/render/quality.ts';
  import { env } from '../../lib/fx/core.ts';
  import { PLAIN_PAINT } from '../../lib/character/regions.ts';
  import type { Look } from '../../lib/character/look.ts';
  import { characterRules } from '../../lib/character/rules.ts';
  import {
    WORLD_HEIGHT,
    WORLD_WIDTH,
    WORLD_MAP,
    walkable,
    type Point,
  } from '../../lib/game/world.ts';
  import type { Season, WorldLife } from '../../lib/game/world-life.ts';
  import { worldBlocks } from '../../lib/game/world-voxel.ts';
  import { roomBlocks, ROOM_POINT } from '../../lib/game/world-room.ts';
  import { safeCameraDistance } from '../../lib/game/world-camera.ts';
  import { cameraAngle } from '../../lib/game/world-controls.ts';
  import { cabinMesh, combineMeshes } from '../../lib/game/world-architecture.ts';
  import { natureMesh } from '../../lib/game/world-nature.ts';
  import { landscapeBlocks, landscapeMesh } from '../../lib/game/world-landscape.ts';
  import { meshBlocks } from '../../lib/game/world-mesh.ts';
  import { newPlant, stepPlant, type FootPlant, type Vec } from '../../lib/game/world-leg-ik.ts';
  import {
    createBirdRig,
    skinBird,
    type Clip,
    type BirdRig,
    JOINTS,
  } from '../../lib/game/world-bird-rig.ts';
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
    pitchOffset?: number;
    zoom: number;
    altitude: number;
    residentPoint: Point;
    affection?: number;
    arrival?: boolean;
    indoors?: boolean;
    onCameraAngle?: (angle: number) => void;
    quality?: QualityMode;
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
    pitchOffset = 0,
    zoom,
    altitude,
    residentPoint,
    affection = 0,
    arrival = false,
    indoors = false,
    onCameraAngle,
    quality = 'auto',
  }: Props = $props();
  let canvas = $state<HTMLCanvasElement>();
  let cssSize = $state({ width: 960, height: 576 });
  let pixelRatio = $state(1);
  let autoTier = $state<QualityTier>('balanced');
  const cadence = createAdaptiveQuality();
  const tier = $derived(quality === 'auto' ? autoTier : quality);
  const surfaceSize = $derived(renderSize(cssSize.width, cssSize.height, pixelRatio, tier));
  let renderer = $state<WorldRenderer | null>(null);
  let fallback = $state(false);
  let visible = $state(true);
  $effect(() => {
    // Visibility interrupts samples but preserves the tier reached on this device.
    if (!visible) cadence.suspend();
  });
  $effect(() => {
    if (quality === 'auto') {
      cadence.reset();
      autoTier = 'balanced';
    }
  });
  const terrain = $derived(
    indoors
      ? meshBlocks(roomBlocks(living?.decoration ?? 'plain'))
      : combineMeshes(
          meshBlocks([
            ...landscapeBlocks(season, true),
            ...worldBlocks(season, living, undefined, true),
          ]),
          landscapeMesh(season),
          cabinMesh(season),
        ),
  );
  const nature = $derived(indoors ? new Float32Array(0) : natureMesh(season));
  const companion = $derived(createBirdRig(look, characterRules.palette));
  const residentRig = $derived(
    createBirdRig(
      {
        ...look,
        form: characterRules.forms[2]!,
        mood: 'off',
        parts: [],
        paint: { ...PLAIN_PAINT, body: { 4: 5, 3: 6 }, crest: { 2: 6 }, plume: { 12: 5, 10: 6 } },
      },
      characterRules.palette,
    ),
  );

  let displayed: Point | undefined;
  let height = 0;
  let cameraYaw = Math.PI / 4;
  let cameraPitch = 0.64;
  let heading = Math.PI / 4;
  let facing = heading;
  let lastAffection = 0;
  let pleasedStart = 0;
  let cameraDistance = 8.8;
  let lastFrame = 0;
  let previousGoal: Point | undefined;
  let uploadedTerrain: Float32Array | undefined;
  let uploadedNature: Float32Array | undefined;
  let clip: Clip = 'idle';
  let previousClip: Clip = 'idle';
  let clipStarted = 0;
  let lastRender = 0;
  let plants: [FootPlant, FootPlant] | null = null;
  let plantRig: BirdRig | null = null;
  let bank = 0;
  let stridePhase = 0;
  let nextFoot = 0;
  let lastIndoors = false;
  let residentDisplayed: Point | undefined;
  let residentHeading = 0;
  let residentStride = 0;
  let arrivalPlayed = false;

  onMount(() => {
    let active: WorldRenderer | null = null;
    const element = canvas;
    let inView = true;
    let observer: IntersectionObserver | undefined;
    let resize: ResizeObserver | undefined;
    if (element && typeof ResizeObserver !== 'undefined') {
      resize = new ResizeObserver(([entry]) => {
        const w = entry?.contentRect.width ?? 0;
        const h = entry?.contentRect.height ?? 0;
        if (w < 2 || h < 2) return;
        if (cssSize.width !== w || cssSize.height !== h) cssSize = { width: w, height: h };
        pixelRatio = window.devicePixelRatio || 1;
      });
      resize.observe(element);
    }
    function lose() {
      fallback = true;
      renderer = null;
    }
    function visibility() {
      visible = !document.hidden && inView;
    }
    document.addEventListener('visibilitychange', visibility);
    visibility();
    if (element && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(([entry]) => {
        inView = entry?.isIntersecting ?? true;
        visibility();
      });
      observer.observe(element);
    }
    try {
      if (element) active = createWorldRenderer(element);
      renderer = active;
      if (!active) fallback = true;
    } catch {
      fallback = true;
    }
    element?.addEventListener('webglcontextlost', lose);
    return () => {
      observer?.disconnect();
      resize?.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      element?.removeEventListener('webglcontextlost', lose);
      active?.dispose();
    };
  });

  $effect(() => {
    const engine = renderer;
    // ResizeObserver's buffer-size update needs a fresh draw, including reduced-motion mode.
    if (surfaceSize.width < 2 || surfaceSize.height < 2) return;
    if (!engine) return;
    const inView = visible;
    const renderTier = tier;
    const automaticQuality = quality === 'auto';
    if (uploadedTerrain !== terrain) {
      engine.terrain(terrain);
      uploadedTerrain = terrain;
    }
    if (uploadedNature !== nature) {
      engine.nature(nature);
      uploadedNature = nature;
    }
    const rig = companion;
    const npcRig = residentRig;
    const npcGoal = { ...residentPoint };
    residentDisplayed ??= npcGoal;
    const isResting = resting;
    const mood = look.mood;
    const pleased = affection > 0;
    if (affection !== lastAffection) {
      lastAffection = affection;
      pleasedStart = performance.now();
    }
    const inRoom = indoors;
    const goal = inRoom ? ROOM_POINT : { x: point.x, y: point.y };
    if (inRoom !== lastIndoors) {
      displayed = goal;
      plants = null;
      lastIndoors = inRoom;
    }
    displayed ??= goal;
    const dx = goal.x - (previousGoal?.x ?? goal.x);
    const dy = goal.y - (previousGoal?.y ?? goal.y);
    const moved = Math.hypot(dx, dy) > 0.005;
    previousGoal = goal;
    const wanted = indoors ? Math.PI / 4 : cameraAngle(yaw);
    const reportAngle = onCameraAngle;
    if (moved) facing = Math.atan2(dx, dy);
    const ground = WORLD_MAP[Math.round(goal.y)]?.[Math.round(goal.x)] === '+' ? 0.16 : 0;
    const targetHeight = flying ? altitude : ground + 0.02;
    const portrait = surfaceSize.height > surfaceSize.width;
    const distance = inRoom
      ? 7
      : zoom === 1
        ? 52
        : zoom > 2
          ? 3.3
          : flying
            ? 8.8
            : portrait
              ? 5.6
              : 6.5;
    const pitch = inRoom
      ? 0.79
      : Math.max(0.2, Math.min(1.15, (zoom > 2 ? 0.35 : 0.64) + pitchOffset));
    const dark = night;
    const inFlight = flying;
    const overview = !inRoom && zoom === 1;
    // Commit a single frame even when the camera controls scroll the canvas offscreen.
    // Keep continuous animation suspended until the scene is visible again.
    const reduced =
      !inView || env.reduced || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (arrival && !arrivalPlayed) {
      arrivalPlayed = true;
      if (!reduced && !inFlight && !inRoom) {
        height = 1.9;
        previousClip = 'fly';
        clip = 'land';
        clipStarted = performance.now();
      }
    }
    let frame = 0;
    function angleStep(from: number, to: number, t: number) {
      return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * t;
    }
    function draw(now: number) {
      if (!engine || document.hidden || !displayed) return;
      const pendingMove = Math.hypot(goal.x - displayed.x, goal.y - displayed.y) > 0.015;
      const cameraMoving =
        Math.abs(Math.sin((cameraYaw - wanted) / 2)) > 0.005 ||
        Math.abs(height - targetHeight) > 0.01 ||
        Math.abs(cameraPitch - pitch) > 0.005;
      const active = inFlight || clip !== 'idle' || zoom > 2 || pendingMove || cameraMoving;
      const frameInterval = active ? 32 : 80;
      if (!reduced && now - lastRender < frameInterval) {
        frame = requestAnimationFrame(draw);
        return;
      }
      lastRender = now;
      if (automaticQuality) {
        const next = cadence.observe(now, active && !reduced);
        if (next) autoTier = next;
      }
      const dt = Math.max(0.016, Math.min(0.08, (now - lastFrame) / 1000));
      lastFrame = now;
      const t = reduced ? 1 : 1 - Math.exp(-dt * 14);
      const dx = goal.x - displayed.x;
      const dy = goal.y - displayed.y;
      const length = Math.hypot(dx, dy);
      // Keep walking speed compatible with stride length; large jumps are teleports.
      const step =
        reduced || inFlight || length > 2.5 ? t : Math.min(t, (dt * 3.8) / (length || 1));
      if (length > 2.5) plants = null;
      const x = displayed.x + dx * step;
      const y = displayed.y + dy * step;
      if (!inFlight && !inRoom && length < 2.5) {
        stridePhase =
          (stridePhase + Math.hypot(x - displayed.x, y - displayed.y) * 16) % (2 * Math.PI);
      }
      displayed = { x, y };
      height += (targetHeight - height) * t;
      cameraYaw = angleStep(cameraYaw, wanted, t);
      cameraPitch += (pitch - cameraPitch) * t;
      const oldHeading = heading;
      heading = angleStep(heading, facing, t);
      const turn = Math.atan2(Math.sin(heading - oldHeading), Math.cos(heading - oldHeading));
      bank += ((inFlight ? Math.max(-0.4, Math.min(0.4, -turn * 2.5)) : 0) - bank) * t;
      const focus = {
        x: overview ? WORLD_WIDTH / 2 : x + 0.5,
        y: overview ? WORLD_HEIGHT / 2 : y + 0.5,
        z: overview ? 0 : zoom > 2 ? height + 0.55 : height * 0.65 + 0.15,
        yaw: cameraYaw,
        pitch: cameraPitch,
        distance,
      };
      const clearDistance = overview || inRoom ? distance : safeCameraDistance(focus);
      cameraDistance = Math.min(
        clearDistance,
        cameraDistance + (clearDistance - cameraDistance) * t,
      );
      const moving = Math.hypot(goal.x - x, goal.y - y) > 0.015;
      const desired: Clip = inFlight
        ? height < targetHeight - 0.35
          ? 'takeoff'
          : 'fly'
        : height > 0.28
          ? 'land'
          : isResting
            ? 'rest'
            : moving
              ? 'walk'
              : 'idle';
      if (clip !== desired) {
        previousClip = clip;
        clip = desired;
        clipStarted = now;
      }
      const time = reduced ? 0 : now / 1000;
      const delight = pleased
        ? Math.min(
            1,
            Math.max(0, (now - pleasedStart) / 120),
            Math.max(0, (1500 - (now - pleasedStart)) / 250),
          )
        : 0;
      let feet: [Vec, Vec] | undefined;
      if (inRoom || inFlight || height > ground + 0.15 || rig.egg || reduced) {
        plants = null;
      } else {
        const cx = x + 0.5;
        const cy = y + 0.5;
        const cos = Math.cos(heading);
        const sin = Math.sin(heading);
        const desired = (['footL', 'footR'] as const).map((name): Vec => {
          const bind = rig.bones[JOINTS.indexOf(name)]!.bind;
          let wx = cx + bind[0] * cos + bind[1] * sin;
          let wy = cy - bind[0] * sin + bind[1] * cos;
          if (!walkable({ x: Math.floor(wx), y: Math.floor(wy) })) {
            wx = cx;
            wy = cy;
          }
          const floor = WORLD_MAP[Math.floor(wy)]?.[Math.floor(wx)] === '+' ? 0.16 : 0;
          return [wx, wy, floor + 0.055];
        }) as [Vec, Vec];
        if (
          !plants ||
          plantRig !== rig ||
          plants.some((p) => Math.hypot(p.anchor[0] - cx, p.anchor[1] - cy) > 0.65)
        ) {
          plants = [newPlant(desired[0]), newPlant(desired[1])];
          plantRig = rig;
          nextFoot = 0;
        }
        const local = (v: Vec): Vec => {
          const dx = v[0] - cx;
          const dy = v[1] - cy;
          return [dx * cos - dy * sin, dx * sin + dy * cos, v[2] - height];
        };
        const leftWasSwinging = plants[0].swingTo !== null;
        const rightWasSwinging = plants[1].swingTo !== null;
        const left = stepPlant(
          plants[0],
          desired[0],
          dt,
          0.08,
          nextFoot === 0 && !rightWasSwinging,
        );
        const right = stepPlant(
          plants[1],
          desired[1],
          dt,
          0.08,
          nextFoot === 1 && !leftWasSwinging,
        );
        if (leftWasSwinging && !plants[0].swingTo) nextFoot = 1;
        else if (rightWasSwinging && !plants[1].swingTo) nextFoot = 0;
        else if (!plants[0].swingTo && !plants[1].swingTo) {
          const lag = (i: 0 | 1) =>
            Math.hypot(desired[i][0] - plants![i].anchor[0], desired[i][1] - plants![i].anchor[1]);
          if (lag(nextFoot === 0 ? 1 : 0) > 0.085 && lag(nextFoot === 0 ? 0 : 1) <= 0.085)
            nextFoot = 1 - nextFoot;
        }
        feet = [local(left), local(right)];
      }
      engine.companion(
        skinBird(rig, {
          clip,
          time,
          previous: previousClip,
          blend: reduced ? 1 : Math.min(1, (now - clipStarted) / 220),
          blink: look.canBlink && !reduced && time % 4.7 > 4.55,
          feet,
          bank,
          mood,
          delight: reduced ? (pleased ? 1 : 0) : delight,
          stridePhase,
        }),
      );
      let npc;
      if (!inRoom && residentDisplayed) {
        const rx = npcGoal.x - residentDisplayed.x;
        const ry = npcGoal.y - residentDisplayed.y;
        const movingNPC = Math.hypot(rx, ry) > 0.015;
        const move = reduced ? 1 : Math.min(1, (dt * 1.8) / (Math.hypot(rx, ry) || 1));
        residentDisplayed = {
          x: residentDisplayed.x + rx * move,
          y: residentDisplayed.y + ry * move,
        };
        if (movingNPC) {
          residentHeading = angleStep(residentHeading, Math.atan2(rx, ry), t);
          residentStride += Math.hypot(rx, ry) * move * 16;
        }
        engine.resident(
          skinBird(npcRig, {
            clip: movingNPC ? 'walk' : 'idle',
            time,
            stridePhase: residentStride,
          }),
        );
        npc = {
          x: residentDisplayed.x + 0.5,
          y: residentDisplayed.y + 0.5,
          z: 0.02,
          heading: residentHeading,
        };
      }
      engine.draw(
        { ...focus, distance: cameraDistance },
        {
          x: x + 0.5,
          y: y + 0.5,
          z: height,
          heading,
        },
        dark,
        time,
        npc,
        renderTier === 'high' ? 2 : renderTier === 'low' ? 0 : 1,
      );
      reportAngle?.(cameraYaw);
      const unsettled =
        moving ||
        Math.abs(height - targetHeight) > 0.01 ||
        Math.abs(cameraDistance - clearDistance) > 0.02 ||
        Math.abs(Math.sin((cameraYaw - wanted) / 2)) > 0.005 ||
        Math.abs(cameraPitch - pitch) > 0.005 ||
        Math.abs(Math.sin((heading - facing) / 2)) > 0.005;
      if (!reduced && (unsettled || inFlight || !overview || (pleased && delight > 0)))
        frame = requestAnimationFrame(draw);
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
    {onCameraAngle}
    {indoors}
  />
{:else}
  <canvas
    bind:this={canvas}
    width={surfaceSize.width}
    height={surfaceSize.height}
    class:night
    data-renderer={renderer ? 'webgl' : 'loading'}
    data-quality={tier}
    data-rig-joints={companion.bones.length}
    data-rig-accessories={companion.accessoryCount}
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
