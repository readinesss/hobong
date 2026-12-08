<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import type { CelestialSky } from '../../world/render/celestial.ts';
  import type { LocalWeather } from '../../world/render/weather.ts';
  import { supportFootTarget, type LandingSite } from '../../world/core/landing-sites.ts';
  import { WorldTrails } from '../../world/render/trails.ts';
  import {
    angleStep,
    approachDistance,
    delightActive,
    delightAt,
    idleAttention,
    idleCuriosity,
    forwardFlightWeight,
    flightBankTarget,
    flightAnimationClip,
    landingContact,
    smoothing,
    surfaceHeight,
    travelWeight,
    visualDelta,
  } from '../../world/render/motion.ts';
  import {
    createAdaptiveQuality,
    renderSize,
    type QualityMode,
    type QualityTier,
  } from '../../world/render/quality.ts';
  import { residentPoseDue, residentPoseInterval } from '../../world/render/animation-budget.ts';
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
  import { createTerrainMemo } from '../../lib/game/world-terrain.ts';
  import { roomBlocks, ROOM_POINT } from '../../lib/game/world-room.ts';
  import { touchCameraDistance } from '../../lib/game/world-touch.ts';
  import { flightView } from '../../world/render/atmosphere.ts';
  import { cameraAngle } from '../../lib/game/world-controls.ts';
  import { natureLod, type NatureLod } from '../../lib/game/world-nature-lod.ts';
  import { meshBlocks } from '../../lib/game/world-mesh.ts';
  import type { Vec } from '../../lib/game/world-leg-ik.ts';
  import { createGait, gaitTooFar, stepGait, type Gait } from '../../world/render/gait.ts';
  import {
    blinkWeight,
    createBirdRig,
    skinBirdVertices,
    type Clip,
    type BirdRig,
    JOINTS,
  } from '../../lib/game/world-bird-rig.ts';
  import {
    createWorldRenderer,
    type Camera3D,
    type WorldRenderer,
  } from '../../lib/game/world-webgl.ts';
  import WorldVoxelScene from './WorldVoxelScene.svelte';

  interface Props {
    look: Look;
    point: Point;
    season: Season;
    living: WorldLife | null;
    night: boolean;
    celestial?: CelestialSky | null;
    weather?: LocalWeather | null;
    flying: boolean;
    resting: boolean;
    yaw: number;
    pitchOffset?: number;
    cameraDirect?: boolean;
    zoom: number;
    altitude: number;
    jumpHeight?: number;
    support?: LandingSite | null;
    residentPoint: Point;
    residentResting?: boolean;
    residentEngaged?: boolean;
    affection?: number;
    arrival?: boolean;
    indoors?: boolean;
    onCameraAngle?: (angle: number) => void;
    onCameraFrame?: (camera: Camera3D, aspect: number) => void;
    quality?: QualityMode;
  }
  let {
    look,
    point,
    season,
    living,
    night,
    celestial = null,
    weather = null,
    flying,
    resting,
    yaw,
    pitchOffset = 0,
    cameraDirect = false,
    zoom,
    altitude,
    jumpHeight = 0,
    support = null,
    residentPoint,
    residentResting = false,
    residentEngaged = false,
    affection = 0,
    arrival = false,
    indoors = false,
    onCameraAngle,
    onCameraFrame,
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
  const terrainMemo = createTerrainMemo();
  const terrain = $derived(
    indoors ? meshBlocks(roomBlocks(living?.decoration ?? 'plain')) : terrainMemo(season, living),
  );
  const nature = $derived(indoors ? new Float32Array(0) : natureLod(season));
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
  let uploadedNature: Float32Array | NatureLod | undefined;
  let clip: Clip = 'idle';
  let previousClip: Clip = 'idle';
  let clipStarted = 0;
  let lastRender = 0;
  const trails = new WorldTrails();
  let gait: Gait | null = null;
  let plantRig: BirdRig | null = null;
  let bank = 0;
  let forwardFlight = 0;
  let gazeYaw = 0;
  let gazePitch = 0;
  let stridePhase = 0;
  let lastIndoors = false;
  let residentDisplayed: Point | undefined;
  let residentHeading = 0;
  let residentHeight = 0.02;
  let residentStride = 0;
  let residentClip: Clip = 'idle';
  let residentPrevious: Clip = 'idle';
  let residentClipStarted = 0;
  let lastResidentPose = -Infinity;
  let lastResidentReduced = false;
  let lastResidentStride = 0;
  let uploadedResidentRig: BirdRig | null = null;
  let uploadedResidentEngine: WorldRenderer | null = null;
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
      const next = !document.hidden && inView;
      if (!next) lastFrame = 0;
      visible = next;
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
    const npcResting = residentResting;
    const npcEngaged = residentEngaged;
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
      trails.clear();
      displayed = goal;
      gait = null;
      lastIndoors = inRoom;
    }
    displayed ??= goal;
    const dx = goal.x - (previousGoal?.x ?? goal.x);
    const dy = goal.y - (previousGoal?.y ?? goal.y);
    const moved = Math.hypot(dx, dy) > 0.005;
    previousGoal = goal;
    const wanted = indoors ? Math.PI / 4 : cameraAngle(yaw);
    const directCamera = cameraDirect && !inRoom;
    const reportAngle = onCameraAngle;
    const reportFrame = onCameraFrame;
    if (moved) facing = Math.atan2(dx, dy);
    const ground = surfaceHeight(WORLD_MAP[Math.round(goal.y)]?.[Math.round(goal.x)], inRoom);
    const landingSupport = support;
    const targetHeight = flying ? altitude : (landingSupport?.top ?? ground) + 0.02 + jumpHeight;
    // A newly mounted or relocated actor on a support starts on its actual surface.
    if (landingSupport && !flying && lastFrame === 0) height = targetHeight;
    const portrait = surfaceSize.height > surfaceSize.width;
    const aerial = flightView(targetHeight);
    const distance = inRoom
      ? 7
      : !flying && zoom === 1
        ? 52
        : touchCameraDistance(zoom, flying ? aerial.distance : portrait ? 5.6 : 6.5);
    const pitch = inRoom
      ? 0.79
      : Math.max(
          0.2,
          Math.min(
            flying ? 1.48 : 1.15,
            (zoom > 2 ? 0.35 : flying ? aerial.pitch : 0.64) + pitchOffset,
          ),
        );
    const dark = night;
    const skyState = celestial;
    const weatherState = weather;
    const inFlight = flying;
    const overview = !inRoom && !flying && zoom === 1;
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
    function draw(now: number) {
      if (!engine || document.hidden || !displayed) return;
      const pendingMove = Math.hypot(goal.x - displayed.x, goal.y - displayed.y) > 0.015;
      const cameraMoving =
        Math.abs(Math.sin((cameraYaw - wanted) / 2)) > 0.005 ||
        Math.abs(height - targetHeight) > 0.01 ||
        Math.abs(cameraPitch - pitch) > 0.005;
      const emotional = pleased && delightActive(now - pleasedStart);
      const residentMoving =
        !inRoom &&
        residentDisplayed !== undefined &&
        Math.hypot(npcGoal.x - residentDisplayed.x, npcGoal.y - residentDisplayed.y) > 0.015;
      const blending = previousClip !== clip && now - clipStarted < 220;
      const active =
        inFlight ||
        clip !== 'idle' ||
        zoom > 2 ||
        pendingMove ||
        cameraMoving ||
        emotional ||
        residentMoving ||
        blending;
      // Altitude changes arrive at simulation cadence. Coalesce redraws even in
      // reduced-motion mode; the final state is still drawn on the next frame.
      const frameInterval = reduced ? (inFlight ? 200 : 80) : active ? 32 : 80;
      if (inView && lastRender > 0 && now - lastRender < frameInterval) {
        frame = requestAnimationFrame(draw);
        return;
      }
      lastRender = now;
      if (automaticQuality) {
        const next = cadence.observe(now, active && !reduced);
        if (next) autoTier = next;
      }
      const dt = visualDelta(now, lastFrame);
      lastFrame = now;
      const t = smoothing(dt, reduced);
      const dx = goal.x - displayed.x;
      const dy = goal.y - displayed.y;
      const length = Math.hypot(dx, dy);
      const { weight, relocated } = travelWeight(length, dt, inFlight, reduced);
      if (relocated) {
        trails.clear();
        gait = null;
        stridePhase = 0;
        bank = 0;
        forwardFlight = 0;
      }
      const x = displayed.x + dx * weight;
      const y = displayed.y + dy * weight;
      if (!inFlight && !inRoom && !relocated) {
        stridePhase =
          (stridePhase + Math.hypot(x - displayed.x, y - displayed.y) * 16) % (2 * Math.PI);
      }
      const travel = Math.hypot(x - displayed.x, y - displayed.y);
      displayed = { x, y };
      // Once physics confirms a stationary perch, never interpolate through solid support.
      const supportedHeight =
        landingSupport && !inFlight ? Math.max(height, landingSupport.top + 0.02) : height;
      const lift = (targetHeight - supportedHeight) * t;
      height = supportedHeight + lift;
      // The simulation target may be on another tile while the visible bird is still moving.
      const perched =
        landingSupport && Math.hypot(x - landingSupport.x, y - landingSupport.y) < 0.4
          ? landingSupport
          : null;
      const visualGround =
        perched?.top ?? surfaceHeight(WORLD_MAP[Math.round(y)]?.[Math.round(x)], inRoom);
      const clearance = height - visualGround;
      const forward = inFlight && !reduced ? forwardFlightWeight(travel, lift, dt) : 0;
      forwardFlight += (forward - forwardFlight) * t;
      cameraYaw = directCamera ? wanted : angleStep(cameraYaw, wanted, t);
      cameraPitch += (pitch - cameraPitch) * (directCamera ? 1 : t);
      const oldHeading = heading;
      heading = angleStep(heading, facing, t);
      const turn = Math.atan2(Math.sin(heading - oldHeading), Math.cos(heading - oldHeading));
      bank += ((inFlight && !reduced ? flightBankTarget(turn, dt) : 0) - bank) * t;
      const focus = {
        x: overview ? WORLD_WIDTH / 2 : x + 0.5,
        y: overview ? WORLD_HEIGHT / 2 : y + 0.5,
        z: overview ? 0 : zoom > 2 ? height + 0.55 : height + 0.15,
        yaw: cameraYaw,
        pitch: cameraPitch,
        distance,
      };
      // Only the requested zoom controls distance; intervening scenery fades in the renderer.
      cameraDistance = approachDistance(cameraDistance, distance, t);
      const moving = Math.hypot(goal.x - x, goal.y - y) > 0.015;
      const desired: Clip = inFlight
        ? flightAnimationClip(clip, height, targetHeight)
        : jumpHeight > 0.02 && height < targetHeight - 0.02
          ? 'takeoff'
          : clearance > 0.15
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
      const delight = pleased ? delightAt(now - pleasedStart) : 0;
      const grounded = !inFlight && clearance <= 0.15;
      const scenicGlance = perched
        ? idleAttention(time, heading, 0, 0) * 1.5
        : idleAttention(time, heading, npcGoal.x - x, npcGoal.y - y);
      const glance =
        !reduced && !inRoom && grounded && !overview && mood !== 'sleep' ? scenicGlance : 0;
      gazeYaw += (glance - gazeYaw) * t;
      const scenicInspect = perched
        ? idleCuriosity(time, 4) * 1.4
        : idleCuriosity(time, Math.hypot(npcGoal.x - x, npcGoal.y - y));
      const inspect =
        !reduced && !inRoom && grounded && !overview && !moving && mood !== 'sleep'
          ? scenicInspect
          : 0;
      gazePitch += (inspect - gazePitch) * t;
      let feet: [Vec, Vec] | undefined;
      const contact = inRoom || inFlight || (reduced && !perched) ? 0 : landingContact(clearance);
      if (contact === 0) {
        gait = null;
      } else {
        const cx = x + 0.5;
        const cy = y + 0.5;
        const cos = Math.cos(heading);
        const sin = Math.sin(heading);
        const desired = (['footL', 'footR'] as const).map((name): Vec => {
          const bind = rig.bones[JOINTS.indexOf(name)]!.bind;
          let wx = cx + bind[0] * cos + bind[1] * sin;
          let wy = cy - bind[0] * sin + bind[1] * cos;
          if (perched) return supportFootTarget(perched, wx, wy);
          if (!walkable({ x: Math.floor(wx), y: Math.floor(wy) })) {
            wx = cx;
            wy = cy;
          }
          const floor = WORLD_MAP[Math.floor(wy)]?.[Math.floor(wx)] === '+' ? 0.16 : 0;
          return [wx, wy, floor + 0.055];
        }) as [Vec, Vec];
        const local = (v: Vec): Vec => {
          const dx = v[0] - cx;
          const dy = v[1] - cy;
          return [dx * cos - dy * sin, dx * sin + dy * cos, v[2] - height];
        };
        if (!grounded || perched) {
          // A perch is stationary: do not carry ground gait anchors or emit ground tracks.
          gait = null;
          feet = [local(desired[0]), local(desired[1])];
        } else {
          if (!gait || plantRig !== rig || gaitTooFar(gait, cx, cy)) {
            gait = createGait(desired);
            plantRig = rig;
          }
          const [left, right] = stepGait(gait, desired, dt, (position) => {
            if (moving && walkable({ x: Math.floor(position[0]), y: Math.floor(position[1]) }))
              trails.foot(position, heading, now);
          });
          feet = [local(left), local(right)];
        }
      }
      engine.companion(
        skinBirdVertices(rig, {
          clip,
          time,
          previous: previousClip,
          blend: reduced ? 1 : Math.min(1, (now - clipStarted) / 220),
          blinkWeight: look.canBlink && !reduced ? blinkWeight(time) : 0,
          feet,
          footContact: contact,
          bank,
          forwardFlight,
          mood,
          delight: reduced ? (pleased ? 1 : 0) : delight,
          stridePhase,
          gazeYaw,
          gazePitch,
        }),
        rig.indices16 ?? undefined,
      );
      if (canvas) {
        const footContact = contact.toFixed(3);
        const footError = feet
          ? Math.max(
              Math.abs(rig.footHeights[0] - feet[0][2]),
              Math.abs(rig.footHeights[1] - feet[1][2]),
            ).toFixed(3)
          : '';
        const renderClearance = clearance.toFixed(3);
        if (canvas.dataset.rigClip !== clip) canvas.dataset.rigClip = clip;
        if (canvas.dataset.footContact !== footContact) canvas.dataset.footContact = footContact;
        if (canvas.dataset.footError !== footError) canvas.dataset.footError = footError;
        if (canvas.dataset.renderClearance !== renderClearance)
          canvas.dataset.renderClearance = renderClearance;
      }
      let npc;
      let residentUnsettled = false;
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
          residentStride = (residentStride + Math.hypot(rx, ry) * move * 16) % (2 * Math.PI);
        } else if (npcEngaged && !inFlight) {
          const px = x - residentDisplayed.x;
          const py = y - residentDisplayed.y;
          if (Math.hypot(px, py) > 0.05)
            residentHeading = angleStep(residentHeading, Math.atan2(px, py), reduced ? 1 : t);
        }
        const npcDesired: Clip = movingNPC ? 'walk' : npcResting && !npcEngaged ? 'rest' : 'idle';
        const changedClip = residentClip !== npcDesired;
        if (changedClip) {
          residentPrevious = residentClip;
          residentClip = npcDesired;
          residentClipStarted = now;
        }
        const floor = surfaceHeight(
          WORLD_MAP[Math.round(residentDisplayed.y)]?.[Math.round(residentDisplayed.x)],
        );
        residentHeight += (floor + 0.02 - residentHeight) * t;
        residentUnsettled =
          Math.hypot(npcGoal.x - residentDisplayed.x, npcGoal.y - residentDisplayed.y) > 0.015 ||
          Math.abs(floor + 0.02 - residentHeight) > 0.01;
        const horizontal = cameraDistance * Math.cos(cameraPitch);
        const eyeDistance = Math.hypot(
          focus.x + horizontal * Math.sin(cameraYaw) - residentDisplayed.x - 0.5,
          focus.y + horizontal * Math.cos(cameraYaw) - residentDisplayed.y - 0.5,
          focus.z + cameraDistance * Math.sin(cameraPitch) - residentHeight,
        );
        const interval = residentPoseInterval(eyeDistance, npcEngaged, renderTier);
        const force =
          changedClip ||
          lastResidentReduced !== reduced ||
          (reduced && lastResidentStride !== residentStride) ||
          uploadedResidentRig !== npcRig ||
          uploadedResidentEngine !== engine;
        if (residentPoseDue(now, lastResidentPose, interval, force, reduced)) {
          engine.resident(
            skinBirdVertices(npcRig, {
              clip: residentClip,
              previous: residentPrevious,
              blend: reduced ? 1 : Math.min(1, (now - residentClipStarted) / 220),
              time,
              blinkWeight: reduced ? 0 : blinkWeight(time + 1.7),
              stridePhase: residentStride,
            }),
            npcRig.indices16 ?? undefined,
          );
          lastResidentPose = now;
          lastResidentReduced = reduced;
          lastResidentStride = residentStride;
          uploadedResidentRig = npcRig;
          uploadedResidentEngine = engine;
        }
        npc = {
          x: residentDisplayed.x + 0.5,
          y: residentDisplayed.y + 0.5,
          z: residentHeight,
          heading: residentHeading,
        };
      } else {
        lastResidentPose = -Infinity;
      }
      if (reduced || inRoom) {
        trails.clear();
      } else if (inFlight && !relocated) {
        trails.fly([x + 0.5, y + 0.5, height + 0.32], heading, now);
      } else if (!inFlight) {
        trails.stopFlight();
      }
      const marks = trails.mesh(now);
      engine.trails?.(marks.feet, marks.clouds);
      engine.draw(
        { ...focus, distance: cameraDistance, occlusionFade: !overview && !inRoom },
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
        !inRoom,
        skyState,
        weatherState,
      );
      reportAngle?.(cameraYaw);
      reportFrame?.({ ...focus, distance: cameraDistance }, surfaceSize.width / surfaceSize.height);
      const unsettled =
        moving ||
        Math.abs(height - targetHeight) > 0.01 ||
        Math.abs(cameraDistance - distance) > 0.02 ||
        Math.abs(Math.sin((cameraYaw - wanted) / 2)) > 0.005 ||
        Math.abs(cameraPitch - pitch) > 0.005 ||
        Math.abs(Math.sin((heading - facing) / 2)) > 0.005;
      if (
        !reduced &&
        (unsettled ||
          inFlight ||
          !overview ||
          emotional ||
          residentUnsettled ||
          trails.visible ||
          (previousClip !== clip && now - clipStarted < 220))
      )
        frame = requestAnimationFrame(draw);
    }
    // Do not subscribe the render effect to state read indirectly by frame callbacks.
    // Continuous motion is presented on the browser's frame boundary, not in physics updates.
    if (reduced && !inFlight) untrack(() => draw(performance.now()));
    else frame = requestAnimationFrame(draw);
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
    class:aboveClouds={flying && altitude >= 33}
    data-renderer={renderer ? 'webgl' : 'loading'}
    data-quality={tier}
    data-rig-joints={companion.bones.length}
    data-rig-accessories={companion.accessoryCount}
    data-rig-glasses={companion.glassesMesh}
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
  canvas.aboveClouds:not(.night) {
    background:
      radial-gradient(ellipse at 21% 19%, #fff7d6aa 0%, transparent 19%),
      linear-gradient(#397fc6, #a6d1eb 65%, #e1eaf0);
  }
  canvas.night {
    background:
      radial-gradient(circle at 18% 14%, #e8ebd4 0 1.8%, transparent 2%),
      linear-gradient(#172642, #516c87);
  }
</style>
