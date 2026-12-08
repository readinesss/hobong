<script lang="ts">
  import { onMount, type Snippet } from 'svelte';
  import { miniMapPaths } from '../../world/render/minimap.ts';
  import { MOUNTAIN_SITES, siteNear, type LandingSite } from '../../world/core/landing-sites.ts';
  import RegionPanel from '../../world/geo/RegionPanel.svelte';
  import CommunityPanel from '../../world/geo/CommunityPanel.svelte';
  import {
    readRegion,
    regionOf,
    saveRegion,
    REGION_EVENT,
    REGION_KEY,
  } from '../../world/geo/region.ts';
  import {
    readLocalWeather,
    weatherKind,
    weatherNames,
    type LocalWeather,
  } from '../../world/render/weather.ts';
  import { realSky, seasonAt } from '../../world/render/celestial.ts';
  import { createFixedLoop, TICK_SECONDS } from '../../world/core/loop.ts';
  import { stepGround, stepAir } from '../../world/core/actions.ts';
  import { createClimbInput, createDirectionInput } from '../../world/core/input.ts';
  import type { QualityMode } from '../../world/render/quality.ts';
  import { SvelteMap } from 'svelte/reactivity';
  import { env } from '../../lib/fx/core.ts';
  import type { Look } from '../../lib/character/look.ts';
  import Sprite from '../../lib/ui/Sprite.svelte';
  import Modal from '../../lib/ui/Modal.svelte';
  import { groundPointAtScreen, pinchZoom } from '../../lib/game/world-touch.ts';
  import { groundLineClear, groundTile, groundToward } from '../../world/core/world-analog.ts';
  import type { Camera3D } from '../../lib/game/world-webgl.ts';
  import {
    cameraAngle,
    relativeHeldStep,
    screenVector,
    WALK_REPEAT_MS,
  } from '../../lib/game/world-controls.ts';
  import {
    residentCanGreet,
    residentGreeting,
    residentGroundPlayer,
    residentStep,
  } from '../../lib/game/world-resident.ts';
  import { WorldAmbience } from '../../lib/game/world-ambience.ts';
  import WorldThreeScene from './WorldThreeScene.svelte';
  import WorldFishing from './WorldFishing.svelte';
  import WorldAdventure from './WorldAdventure.svelte';
  import { discover, emptyInventory, equip, type GearSlot } from '../../world/core/inventory.ts';
  import { withAdventureEquipment } from '../../world/appearance/adventure-look.ts';
  import { characterRules } from '../../lib/character/rules.ts';
  import AltitudeControls from '../../world/ui/AltitudeControls.svelte';
  import {
    LEVEL_READOUT,
    flightReadout,
    verticalCommand,
  } from '../../world/core/flight-instruments.ts';
  import { SCENERY_IDS, type SceneryId } from '../../lib/game/world-scenery.ts';
  import { accessJourney } from '../../world/save/access.ts';
  import {
    WORLD_SAVE,
    LEGACY,
    unavailableJourney,
    type WorldSnapshot,
    type JourneyChange,
  } from '../../world/save/journey.ts';
  import WorldJourneyPanel from './WorldJourneyPanel.svelte';
  import {
    airAdvance,
    airStart,
    airTile,
    MIN_ALTITUDE,
    planLanding,
    planElevatedLanding,
    flightFloor,
    sampleLanding,
    stepJump,
    type AirState,
    type LandingPlan,
  } from '../../lib/game/world-flight.ts';
  import {
    WORLD_MAP,
    WORLD_WIDTH,
    WORLD_HEIGHT,
    SPAWN,
    PLACES,
    walkable,
    placeAt,
    directionForKey,
    type Direction,
    type Point,
  } from '../../lib/game/world.ts';
  import { itemName, WORLD_ITEMS } from '../../world/content/index.ts';

  import {
    SEASONS,
    DECORATIONS,
    fishAt,
    worldActivity,
    takeOff,
    flyTo,
    land,
    cameraOffset,
    walkToward,
    type Flight,
    type Season,
    type Decoration,
    type WorldActivity,
  } from '../../lib/game/world-life.ts';

  let {
    look,
    onclose,
    standalone = false,
    arrival = false,
    independent = false,
    onremember,
    extraMenu,
  }: {
    look: Look;
    onclose: () => void;
    standalone?: boolean;
    arrival?: boolean;
    independent?: boolean;
    onremember?: () => string;
    extraMenu?: Snippet;
  } = $props();
  let point = $state({ ...SPAWN });
  // Only the first 3D scene receives the cosmetic landing; toggling 2D must not replay it.
  let arriving = $state(false);
  let snapshot = $state.raw<WorldSnapshot>({ data: null, undo: null, writable: false, notice: '' });
  const postcards = $derived(snapshot.data?.postcards ?? null);
  const scenery = $derived(snapshot.data?.scenery ?? null);
  const inventory = $derived(snapshot.data?.inventory ?? emptyInventory());
  const adventureLook = $derived(withAdventureEquipment(look, inventory, characterRules));
  let saveError = $state('');
  async function refreshJourney() {
    try {
      snapshot = await accessJourney();
    } catch {
      snapshot = unavailableJourney();
    }
  }
  async function commit(change: JourneyChange) {
    try {
      snapshot = await accessJourney(change);
      saveError = '';
      return true;
    } catch (error) {
      saveError =
        error instanceof Error && error.name === 'Error'
          ? error.message
          : '월드 기록을 저장하지 못했어요. 저장 공간과 권한을 확인해 주세요.';
      await refreshJourney();
      return false;
    }
  }
  let affection = $state(0);
  let affectionTimer: ReturnType<typeof setTimeout> | undefined;
  let region = $state(readRegion());
  const skyRegionName = $derived(regionOf(region?.region)?.name ?? '서울');
  let nowUtc = $state(Date.now());
  let previewNight = $state<boolean | null>(null);
  let manualSeason = $state(false);
  const celestial = $derived(
    previewNight === null
      ? realSky(nowUtc, regionOf(region?.region)?.lat, regionOf(region?.region)?.lon)
      : null,
  );
  const night = $derived(previewNight ?? (celestial?.daylight ?? 1) < 0.3);
  let liveWeather = $state(false);
  let weather = $state<LocalWeather | null>(null);
  let weatherLoading = $state(false);
  let weatherEnabled = $state(false);
  let weatherError = $state(false);
  const weatherType = $derived(weather ? weatherKind(weather.code) : 'clear');

  function requestWeather() {
    if (!liveWeather || weatherLoading) return;
    const chosen = regionOf(region?.region);
    if (!chosen || !region?.weather) {
      if (!menuOpen) toggleMenu();
      message = '플레이 지역과 날씨 연동을 설정해 주세요.';
      return;
    }
    weatherEnabled = true;
    weatherLoading = true;
    weatherError = false;
    window.dispatchEvent(
      new CustomEvent('hobong-weather-request', {
        detail: { latitude: chosen.lat, longitude: chosen.lon },
      }),
    );
  }

  function stopWeather() {
    weatherEnabled = false;
    weather = null;
    weatherLoading = false;
    weatherError = false;
    window.dispatchEvent(new CustomEvent('hobong-weather-disable'));
  }
  function disableWeather() {
    if (region) saveRegion({ ...region, weather: false });
    stopWeather();
  }
  const fullView = true;
  let menuOpen = $state(false);
  let bagOpen = $state(false);
  let tapMark = $state<{ x: number; y: number; id: number; goal: Point } | null>(null);
  let tapId = 0;
  let tapTimer: ReturnType<typeof setTimeout> | undefined;
  let nativeFull = $state(false);
  let groundPosition = $state<Point | null>(null);
  let stick = $state<Point>({ x: 0, y: 0 });
  let stickId: number | null = null;
  const captures = new SvelteMap<number, HTMLElement>();
  function capture(event: PointerEvent) {
    const element = event.currentTarget as HTMLElement;
    element.setPointerCapture(event.pointerId);
    captures.set(event.pointerId, element);
  }
  function releaseCaptures() {
    for (const [id, element] of captures) {
      if (element.hasPointerCapture(id)) element.releasePointerCapture(id);
    }
    captures.clear();
  }
  function forgetCapture(event: PointerEvent) {
    captures.delete(event.pointerId);
  }
  let pitchOffset = $state(0);
  function toggleMenu() {
    clearInput();
    menuOpen = !menuOpen;
    if (menuOpen) bagOpen = false;
    if (menuOpen) void refreshJourney();
    else mapButton?.focus({ preventScroll: true });
  }
  function toggleBag() {
    clearInput();
    bagOpen = !bagOpen;
    if (bagOpen) {
      menuOpen = false;
      void refreshJourney();
    } else mapButton?.focus({ preventScroll: true });
  }
  function closeWorld() {
    clearInput();
    if (document.fullscreenElement === worldElement) void document.exitFullscreen().catch(() => {});
    onclose();
  }
  function updateStick(event: PointerEvent) {
    if (stickId !== event.pointerId) return;
    const b = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const x = (event.clientX - b.left - b.width / 2) / (b.width * 0.36);
    const y = (event.clientY - b.top - b.height / 2) / (b.height * 0.36);
    const scale = Math.max(1, Math.hypot(x, y));
    stick = { x: x / scale, y: y / scale };
  }
  function startStick(event: PointerEvent) {
    if (
      event.button !== 0 ||
      stickId !== null ||
      indoors ||
      menuOpen ||
      bagOpen ||
      (flight && !air)
    )
      return;
    event.preventDefault();
    mapButton?.focus({ preventScroll: true });
    stickId = event.pointerId;
    capture(event);
    target = null;
    preciseTarget = null;
    routeWaypoint = null;
    routeGoal = null;
    automatic = false;
    resting = false;
    updateStick(event);
  }
  function stopStick(event?: PointerEvent) {
    if (event) forgetCapture(event);
    if (event && event.pointerId !== stickId) return;
    stickId = null;
    stick = { x: 0, y: 0 };
  }
  let worldElement = $state<HTMLDivElement>();
  let fullButton = $state<HTMLButtonElement>();
  let fullPending = false;

  async function toggleFullscreen() {
    if (nativeFull) {
      leaveFullscreen();
      return;
    }
    if (!worldElement || fullPending) return;
    const element = worldElement;
    clearInput();
    // On iOS and in embedded/file environments this falls back to an immersive CSS viewport.
    if (typeof element.requestFullscreen === 'function' && document.fullscreenEnabled) {
      fullPending = true;
      try {
        await element.requestFullscreen();
        nativeFull = document.fullscreenElement === element;
        if (!mounted && nativeFull) void document.exitFullscreen().catch(() => {});
      } catch {
        nativeFull = false;
      } finally {
        fullPending = false;
      }
    }
    if (!menuOpen) mapButton?.focus({ preventScroll: true });
  }
  function leaveFullscreen() {
    clearInput();
    if (document.fullscreenElement === worldElement) void document.exitFullscreen().catch(() => {});
    nativeFull = false;
    fullButton?.focus({ preventScroll: true });
  }
  function fullscreenChanged() {
    if (nativeFull && document.fullscreenElement !== worldElement) {
      nativeFull = false;
      clearInput();
      fullButton?.focus({ preventScroll: true });
    }
  }
  function fullscreenKeys(event: KeyboardEvent) {
    if (!fullView || !worldElement) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopImmediatePropagation();
      if (bagOpen) toggleBag();
      else if (menuOpen) toggleMenu();
      else if (nativeFull) leaveFullscreen();
      else if (independent) toggleMenu();
      else closeWorld();
      return;
    }
    if (event.key !== 'Tab') return;
    const items = [
      ...worldElement.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, a[href]',
      ),
    ].filter((el) => el.offsetParent !== null);
    const first = items[0];
    const last = items[items.length - 1];
    if (
      event.shiftKey &&
      (document.activeElement === first || !worldElement.contains(document.activeElement))
    ) {
      event.preventDefault();
      last?.focus();
    } else if (
      !event.shiftKey &&
      (document.activeElement === last || !worldElement.contains(document.activeElement))
    ) {
      event.preventDefault();
      first?.focus();
    }
  }
  let indoors = $state(false);
  let sound = $state(false);
  let audioPending = $state(false);
  const ambience = new WorldAmbience();
  let mounted = true;
  $effect(() => {
    const nearWater = place?.water ?? false;
    if (sound) ambience.adjust(nearWater, indoors);
  });
  async function toggleSound() {
    if (audioPending) return;
    if (sound) {
      ambience.dispose();
      sound = false;
      return;
    }
    audioPending = true;
    try {
      await ambience.start();
      if (!mounted) {
        ambience.dispose();
        return;
      }
      sound = true;
      if (document.hidden) ambience.pause();
    } catch {
      message = '이 브라우저에서는 환경음을 재생하지 못했어요.';
    } finally {
      audioPending = false;
    }
  }
  function audioVisibility() {
    if (document.hidden) ambience.pause();
    else if (sound)
      void ambience.resume().catch(() => {
        sound = false;
        ambience.dispose();
      });
  }
  function toggleRoom() {
    if (!indoors && (support || flight || place?.id !== 'home' || !voxel)) return;
    indoors = !indoors;
    target = null;
    automatic = false;
    resting = indoors;
    clearInput();
    message = indoors ? '우리 집에서 편하게 쉬어요.' : '다시 바람의 마을로 나왔어요.';
  }
  let resting = $state(false);
  let flight = $state<Flight | null>(null);
  let air = $state<AirState | null>(null);
  let approach = $state<LandingPlan | null>(null);
  let support = $state<LandingSite | null>(null);
  let expedition = $state(false);
  const nearbySite = $derived(air ? siteNear(air, air.altitude, !!air.expedition) : undefined);
  let approachElapsed = 0;
  let altitudeGoal = $state<number | null>(null);
  let levelFlight = $state(false);
  let instruments = $state(LEVEL_READOUT);
  let lastLandingTry = -Infinity;
  let flightDirection: Point = { x: 1, y: 0 };
  let jumpHeight = $state(0);
  let jumpVelocity = 0;
  let lastJump = -Infinity;
  const directionInput = createDirectionInput();
  let held: Direction[] = [];
  let nextWalkAt = 0;
  const movementLoop = createFixedLoop();
  const climbInput = createClimbInput();
  const living = $derived(snapshot.data?.life ?? null);
  let season = $state<Season>(seasonAt(Date.now()));
  let zoom = $state(1.5);
  let mapButton = $state<HTMLButtonElement>();
  let target = $state<Point | null>(null);
  let preciseTarget: Point | null = null;
  let routeWaypoint: Point | null = null;
  let routeGoal: Point | null = null;
  let voxel = $state(true);
  let quality = $state<QualityMode>('auto');
  let yaw = $state(0);
  let renderedAngle = cameraAngle(0);
  let renderedCamera: { camera: Camera3D; aspect: number } | null = null;
  function reportCameraFrame(camera: Camera3D, aspect: number) {
    renderedCamera = { camera, aspect };
    mapButton?.setAttribute('data-camera-distance', String(camera.distance));
  }
  function reportCameraAngle(angle: number) {
    renderedAngle = angle;
    mapButton?.setAttribute('data-camera-angle', String(angle));
    mapButton?.style.setProperty('--camera-heading', `${(angle * 180) / Math.PI}deg`);
  }
  function rotateCamera(delta: number) {
    yaw = (yaw + delta + 4) % 4;
    mapButton?.focus({ preventScroll: true });
  }
  function resetCamera() {
    yaw = 0;
    pitchOffset = 0;
    zoom = 1.5;
    mapButton?.focus({ preventScroll: true });
  }
  function inputAngle() {
    return voxel ? renderedAngle : 0;
  }
  function glidePassable(p: Point) {
    const tile = WORLD_MAP[p.y]?.[p.x];
    return !!tile && tile !== '#';
  }
  let drag: { x: number; y: number; yaw: number; pitch: number; pointer: number } | null = null;
  let skipClick = false;
  const sceneTouches = new SvelteMap<number, Point>();
  let pinch: { span: number; zoom: number } | null = null;
  function touchSpan() {
    const [a, b] = [...sceneTouches.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }
  let orbiting = $state(false);
  let automatic = $state(false);
  let destination = 0;
  const seasonNames = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' };
  const gardenNames = { empty: '빈 화단', seed: '씨앗', sprout: '새싹', bloom: '꽃이 활짝' };
  let residentIndex = 1;
  let residentPause = 0;
  let residentPoint = $state({ x: 3, y: 4 });
  let residentActivity = $state('산책 중');
  const residentPlayer = $derived(residentGroundPlayer(point, !!flight, !!support, indoors));
  const resident = $derived(residentCanGreet(residentPlayer, residentPoint));
  let message = $state('바람의 둥지에 도착했어요. 함께 산책해요!');
  const place = $derived(support ? undefined : placeAt(point));
  const cameraX = $derived(cameraOffset(point.x, WORLD_WIDTH, zoom));
  const cameraY = $derived(cameraOffset(point.y, WORLD_HEIGHT, zoom));
  const actionLabel = $derived(
    flight
      ? '착지하기'
      : support || indoors
        ? '호봉이 쓰다듬기'
        : resident
          ? '주민에게 인사'
          : place
            ? '여행 엽서 남기기'
            : resting
              ? '일어나기'
              : '잠깐 쉬기',
  );
  const controls = [
    { direction: 'up', label: '위', mark: '▲' },
    { direction: 'left', label: '왼쪽', mark: '◀' },
    { direction: 'down', label: '아래', mark: '▼' },
    { direction: 'right', label: '오른쪽', mark: '▶' },
  ] as const;

  onMount(() => {
    liveWeather = document.documentElement.dataset.liveWeather === 'true';
    const clock = window.setInterval(() => {
      if (document.hidden) return;
      nowUtc = Date.now();
      if (!manualSeason)
        season = seasonAt(nowUtc, regionOf(region?.region)?.lon, regionOf(region?.region)?.lat);
    }, 30000);
    function weatherResult(event: Event) {
      if (!region?.weather || !weatherEnabled) return;
      const next = readLocalWeather((event as CustomEvent<unknown>).detail);
      weatherLoading = false;
      weatherError = !next;
      weather = next;
      weatherEnabled = true;
      if (next) {
        previewNight = null;
        if (!manualSeason) season = seasonAt(nowUtc, next.longitude, next.latitude);
      }
    }
    window.addEventListener('hobong-weather-data', weatherResult);
    window.dispatchEvent(new CustomEvent('hobong-weather-active', { detail: true }));
    function regionChanged() {
      stopWeather();
      region = readRegion();
      if (!manualSeason)
        season = seasonAt(nowUtc, regionOf(region?.region)?.lon, regionOf(region?.region)?.lat);
      if (region?.weather) requestWeather();
    }
    function regionStorage(event: StorageEvent) {
      if (event.key === REGION_KEY || event.key === null) regionChanged();
    }
    window.addEventListener(REGION_EVENT, regionChanged);
    window.addEventListener('storage', regionStorage);
    regionChanged();
    arriving = arrival;
    const arrivalTimer = window.setTimeout(() => (arriving = false), 1300);
    document.addEventListener('fullscreenchange', fullscreenChanged);
    document.addEventListener('keydown', fullscreenKeys, true);
    if (standalone) mapButton?.focus({ preventScroll: true });
    void refreshJourney();
    function sync(event: StorageEvent) {
      if (
        event.key === WORLD_SAVE ||
        event.key === null ||
        Object.values(LEGACY).some((key) => key === event.key)
      )
        void refreshJourney();
    }
    function refreshVisible() {
      if (!document.hidden) void refreshJourney();
    }
    window.addEventListener('storage', sync);
    window.addEventListener('focus', refreshVisible);
    window.addEventListener('pageshow', refreshVisible);
    document.addEventListener('visibilitychange', refreshVisible);
    const orientation = window.matchMedia('(orientation: portrait)');
    function currentPortrait() {
      const rect = worldElement?.getBoundingClientRect();
      return rect && rect.width > 0 && rect.height > 0
        ? rect.height >= rect.width
        : orientation.matches;
    }
    let portrait = currentPortrait();
    function orientationChanged() {
      const next = currentPortrait();
      if (portrait === next) return false;
      portrait = next;
      clearInput();
      return true;
    }
    // Safari can deliver resize after an interval callback. Check the live media
    // query before physics as well as listening for all viewport changes.
    orientation.addEventListener('change', orientationChanged);
    window.addEventListener('resize', orientationChanged);
    window.visualViewport?.addEventListener('resize', orientationChanged);
    const orientationObserver = new ResizeObserver(orientationChanged);
    if (worldElement) orientationObserver.observe(worldElement);
    window.addEventListener('blur', clearInput);
    document.addEventListener('visibilitychange', clearInput);
    document.addEventListener('visibilitychange', audioVisibility);
    movementLoop.reset(performance.now());
    const flightTimer = window.setInterval(() => {
      // Read layout only while a movement source is held, not on idle ticks.
      if ((stickId !== null || held.length || air || sceneTouches.size) && orientationChanged())
        return;
      movementLoop.advance(performance.now(), document.hidden, (now) => {
        if (jumpVelocity || jumpHeight) {
          const next = stepJump(jumpHeight, jumpVelocity, TICK_SECONDS);
          jumpHeight = next.height;
          jumpVelocity = next.velocity;
        }
        if (support && !air) return;
        if (approach) {
          approachElapsed += TICK_SECONDS;
          const sample = sampleLanding(approach, approachElapsed);
          setAirPosition(sample.state);
          if (sample.done) completeLanding(sample.state);
          return;
        }
        if (stickId !== null && !indoors && !flight) {
          const next = stepGround(groundPosition ?? point, stick, inputAngle());
          groundPosition = next.position;
          if (next.tile.x !== point.x || next.tile.y !== point.y) {
            point = next.tile;
            message = placeAt(next.tile)?.line ?? '호봉이와 산책 중이에요.';
          }
          return;
        }
        if (air && stickId !== null) {
          const climb = climbRate(Math.hypot(stick.x, stick.y) > 0.12);
          setAirPosition(stepAir(air, { kind: 'stick', value: stick }, inputAngle(), climb));
          checkAutoLanding(climb, now);
          return;
        }
        if (!air) {
          if (voxel && !flight && !indoors) {
            if (held.length) continuousWalk(held);
            else if (stickId === null) followGroundRoute();
            return;
          }
          if (held.length && now >= nextWalkAt) {
            nextWalkAt = now + WALK_REPEAT_MS;
            moveHeld(held);
          }
          return;
        }
        const climb = climbRate(held.length > 0);
        if (!held.length && climb === 0 && !air.vx && !air.vy) {
          instruments = LEVEL_READOUT;
          return;
        }
        setAirPosition(stepAir(air, { kind: 'keys', value: held }, inputAngle(), climb));
        checkAutoLanding(climb, now);
      });
    }, TICK_SECONDS * 1000);
    const residentTimer = window.setInterval(() => {
      if (document.hidden || env.reduced || resident || indoors) return;
      const next = residentStep(residentPoint, residentIndex, residentPlayer, residentPause);
      residentIndex = next.index;
      residentPause = next.pauseTicks;
      residentPoint = next.point;
      residentActivity = next.activity;
    }, 2200);
    const timer = window.setInterval(() => {
      if (voxel || (!automatic && !target) || document.hidden || flight || indoors) return;
      if (automatic && env.reduced) return;
      if (document.activeElement?.matches('input, select, textarea')) return;
      const goal = target ?? PLACES[destination % PLACES.length]!;
      if (point.x === goal.x && point.y === goal.y) {
        resting = true;
        if (target) target = null;
        else destination += 1;
        message = (placeAt(goal)?.name ?? '목적지') + '에 도착했어요!';
        return;
      }
      const next = walkToward(point, goal);
      if (next.x === point.x && next.y === point.y) {
        target = null;
        automatic = false;
        message = '길을 찾지 못했어요. 직접 조작해 주세요.';
        return;
      }
      groundPosition = null;
      point = next;
      resting = false;
    }, 420);
    return () => {
      window.dispatchEvent(new CustomEvent('hobong-weather-active', { detail: false }));
      window.removeEventListener('hobong-weather-data', weatherResult);
      window.removeEventListener(REGION_EVENT, regionChanged);
      window.removeEventListener('storage', regionStorage);
      window.removeEventListener('storage', sync);
      window.removeEventListener('focus', refreshVisible);
      window.removeEventListener('pageshow', refreshVisible);
      document.removeEventListener('visibilitychange', refreshVisible);
      orientationObserver.disconnect();
      orientation.removeEventListener('change', orientationChanged);
      window.removeEventListener('resize', orientationChanged);
      window.visualViewport?.removeEventListener('resize', orientationChanged);
      window.removeEventListener('blur', clearInput);
      document.removeEventListener('visibilitychange', clearInput);
      document.removeEventListener('visibilitychange', audioVisibility);
      window.clearTimeout(arrivalTimer);
      mounted = false;
      document.removeEventListener('fullscreenchange', fullscreenChanged);
      document.removeEventListener('keydown', fullscreenKeys, true);
      if (document.fullscreenElement === worldElement)
        void document.exitFullscreen().catch(() => {});
      ambience.dispose();
      window.clearInterval(clock);
      window.clearInterval(flightTimer);
      window.clearInterval(residentTimer);
      window.clearInterval(timer);
      clearTimeout(affectionTimer);
      clearTimeout(tapTimer);
    };
  });

  function release(source: string) {
    directionInput.release(source);
    held = directionInput.directions();
  }
  function clearInput() {
    directionInput.clear();
    held = [];
    stopStick();
    if (drag || sceneTouches.size) skipClick = true;
    drag = null;
    sceneTouches.clear();
    pinch = null;
    orbiting = false;
    releaseCaptures();
    nextWalkAt = 0;
    movementLoop.reset(performance.now());
    climbInput.clear();
    altitudeGoal = null;
    if (!air) levelFlight = false;
    instruments = LEVEL_READOUT;
    if (air && !approach) air = { ...air, vx: 0, vy: 0 };
  }
  function setAirPosition(next: AirState, dt = TICK_SECONDS) {
    if (air) {
      instruments = flightReadout(air, next, dt);
      const dx = next.x - air.x;
      const dy = next.y - air.y;
      if (Math.hypot(dx, dy) > 0.001) flightDirection = { x: dx, y: dy };
    }
    air = next;
    const tile = airTile(next);
    if (tile.x !== point.x || tile.y !== point.y) point = tile;
  }
  function climbRate(moving: boolean) {
    if (!air) return 0;
    const manual = climbInput.value();
    if (manual) altitudeGoal = null;
    if (altitudeGoal !== null && Math.abs(altitudeGoal - air.altitude) < 0.001) altitudeGoal = null;
    return verticalCommand(air.altitude, altitudeGoal, levelFlight, manual, pitchOffset, moving);
  }
  function holdAltitude() {
    altitudeGoal = null;
    levelFlight = true;
    climbInput.clear();
  }
  function checkAutoLanding(climb: number, now: number) {
    if (
      air &&
      climb < 0 &&
      air.altitude <= flightFloor(air, !!air.expedition) + 0.01 &&
      now - lastLandingTry > 500
    ) {
      if (!nearbySite && air.altitude > MIN_ALTITUDE + 0.01) return;
      lastLandingTry = now;
      finishFlight();
    }
  }
  function advanceAir(directions: Direction[], dt: number, rise = 0) {
    if (!air || approach) return;
    let next = air;
    let remaining = Math.min(0.15, dt);
    const angle = inputAngle();
    while (remaining > 0.000001) {
      const step = Math.min(0.05, remaining);
      next = airAdvance(next, directions, step, rise, angle);
      remaining -= step;
    }
    setAirPosition(next, Math.min(0.15, dt));
    checkAutoLanding(rise, performance.now());
  }
  function applyGround(next: Point) {
    groundPosition = next;
    const tile = groundTile(next);
    if (tile.x !== point.x || tile.y !== point.y) {
      point = tile;
      message = placeAt(tile)?.line ?? '호봉이와 산책 중이에요.';
    }
  }
  function continuousWalk(directions: readonly Direction[]) {
    if (support) {
      message = '비행으로 다시 출발해요.';
      return;
    }
    automatic = false;
    target = null;
    preciseTarget = null;
    routeWaypoint = null;
    routeGoal = null;
    resting = false;
    applyGround(
      stepGround(groundPosition ?? point, screenVector(directions), inputAngle()).position,
    );
  }
  function followGroundRoute() {
    if ((!target && !automatic) || bagOpen || (automatic && env.reduced)) return;
    if (document.activeElement?.matches('input, select, textarea')) return;
    const goal = target ?? PLACES[destination % PLACES.length]!;
    const exact = target && preciseTarget ? preciseTarget : goal;
    const from = groundPosition ?? point;
    if (Math.hypot(from.x - exact.x, from.y - exact.y) < 0.000001) {
      resting = true;
      if (target) target = null;
      else destination += 1;
      preciseTarget = null;
      routeWaypoint = null;
      routeGoal = null;
      message = (placeAt(goal)?.name ?? '목적지') + '에 도착했어요!';
      return;
    }
    if (!routeGoal || routeGoal.x !== exact.x || routeGoal.y !== exact.y) {
      routeGoal = exact;
      routeWaypoint = null;
    }
    if (
      !routeWaypoint ||
      Math.hypot(from.x - routeWaypoint.x, from.y - routeWaypoint.y) < 0.000001
    ) {
      if (groundLineClear(from, exact)) routeWaypoint = exact;
      else if (Math.hypot(from.x - point.x, from.y - point.y) > 0.000001) routeWaypoint = point;
      else routeWaypoint = walkToward(point, goal);
    }
    const next = groundToward(from, routeWaypoint, TICK_SECONDS);
    if (next === from) {
      target = null;
      preciseTarget = null;
      routeWaypoint = null;
      routeGoal = null;
      automatic = false;
      message = '길을 찾지 못했어요. 직접 조작해 주세요.';
      return;
    }
    resting = false;
    applyGround(next);
  }
  function moveHeld(directions: readonly Direction[]) {
    if (indoors || support) return;
    if (voxel && !flight) {
      continuousWalk(directions);
      return;
    }
    groundPosition = null;
    automatic = false;
    target = null;
    resting = false;
    if (air) {
      advanceAir([...directions], 0.05);
      return;
    }
    if (flight) {
      const next = flyTo(flight, relativeHeldStep(point, directions, inputAngle(), glidePassable));
      if (next === flight) {
        message = '나무와 마을 경계는 날아서도 넘지 않아요.';
        return;
      }
      flight = next;
      point = next.point;
      if (next.remaining === 0) finishFlight();
      else if (Number.isFinite(next.remaining)) {
        message = '바람을 타고 있어요. 남은 이동 ' + next.remaining + '칸.';
      } else message = '하늘을 자유롭게 여행하고 있어요.';
      return;
    }
    const next = relativeHeldStep(point, directions, inputAngle(), walkable);
    if (next === point) {
      message = '이쪽은 지나갈 수 없어요.';
      return;
    }
    point = next;
    message = placeAt(next)?.line ?? '호봉이와 강변을 산책하고 있어요.';
  }

  function move(direction: Direction) {
    moveHeld([direction]);
  }
  function pressDirection(direction: Direction, source: string) {
    const alreadyHeld = held.includes(direction);
    directionInput.press(source, direction);
    held = directionInput.directions();
    if (alreadyHeld) return;
    if (air) advanceAir([...held], 0.05);
    else {
      moveHeld(held);
      nextWalkAt = performance.now() + WALK_REPEAT_MS;
    }
  }
  function pointerDirection(event: PointerEvent, direction: Direction) {
    if (event.button !== 0) return;
    event.preventDefault();
    if (event.currentTarget instanceof HTMLElement) {
      capture(event);
    }
    pressDirection(direction, 'pointer:' + event.pointerId);
  }
  function endDirection(event: PointerEvent) {
    forgetCapture(event);
    release('pointer:' + event.pointerId);
  }

  function completeLanding(state: AirState) {
    support = approach?.site ?? null;
    point = support?.kind === 'mountain' ? state.lastLand : airTile(state);
    groundPosition = { x: state.x, y: state.y };
    approach = null;
    air = null;
    flight = null;
    pitchOffset = Math.max(-0.46, pitchOffset);
    clearInput();
    message = support ? support.name + '에 내려앉았어요.' : '안전한 땅에 내려왔어요.';
  }
  function finishFlight() {
    if (!flight || approach) return;
    if (air) {
      const plan = planElevatedLanding(air) ?? planLanding(air, flightDirection);
      if (!plan) {
        altitudeGoal = null;
        message = '안전하게 내릴 곳을 찾지 못했어요. 열린 지면으로 이동해 주세요.';
        return;
      }
      approach = plan;
      approachElapsed = 0;
      clearInput();
      message = '앞으로 활공하면서 천천히 내려가요.';
      return;
    }
    groundPosition = null;
    point = land(flight);
    flight = null;
    pitchOffset = Math.max(-0.46, pitchOffset);
    clearInput();
    message = '안전한 땅에 내려왔어요.';
  }
  function jump() {
    if (indoors || !voxel || flight || menuOpen || bagOpen) return;
    if (support) {
      toggleFlight(true);
      return;
    }
    const now = performance.now();
    if (now - lastJump <= 320) {
      lastJump = -Infinity;
      toggleFlight(true);
      return;
    }
    lastJump = now;
    if (jumpHeight > 0) return;
    jumpVelocity = 3.8;
    jumpHeight = 0.001;
    resting = false;
  }
  function toggleFlight(free = false) {
    if (indoors) return;
    if (support) free = true;
    automatic = false;
    target = null;
    resting = false;
    if (flight) finishFlight();
    else {
      clearInput();
      jumpHeight = 0;
      jumpVelocity = 0;
      lastJump = -Infinity;
      flight = takeOff(point, free);
      if (flight) {
        if (free) {
          const start = airStart(groundPosition ?? point);
          air = {
            ...start,
            lastLand: point,
            altitude: support ? support.top + 1.7 : start.altitude,
            ...(expedition ? { expedition: true } : {}),
          };
          support = null;
          flightDirection = screenVector(['up'], inputAngle());
        }
        message = free ? '자유 비행을 시작해요. 원할 때 착지해요.' : '이륙! 다섯 칸을 활공해요.';
      }
    }
  }
  async function activity(action: WorldActivity, line: string) {
    automatic = false;
    target = null;
    if (flight || support) return;
    if (
      await commit({
        kind: 'edit',
        apply: (current) => ({ ...current, life: worldActivity(current.life, action) }),
      })
    )
      message = line;
  }
  async function collectAdventure(id: string, trace: number[]) {
    if (support || flight || indoors || !place) return false;
    const location = place.id;
    let found = false;
    const saved = await commit({
      kind: 'edit',
      apply: (current) => {
        if (flight || indoors || place?.id !== location) return current;
        const bag = current.inventory ?? emptyInventory();
        const next = discover(bag, id, location, trace);
        found = next !== bag;
        return found ? { ...current, inventory: next } : current;
      },
    });
    return saved && found;
  }
  async function equipAdventure(slot: GearSlot, id: string | null) {
    let accepted = false;
    const saved = await commit({
      kind: 'edit',
      apply: (current) => {
        const bag = current.inventory ?? emptyInventory();
        const next = equip(bag, slot, id);
        accepted = next.equipped[slot] === id;
        return next === bag ? current : { ...current, inventory: next };
      },
    });
    return saved && accepted;
  }
  async function catchFish(location: string): Promise<string> {
    if (flight || indoors || place?.id !== location) return '다시 물가에서 낚시해 주세요.';
    automatic = false;
    target = null;
    let caught = '';
    const saved = await commit({
      kind: 'edit',
      apply: (current) => {
        const fish = fishAt(location, current.life.fish)[0];
        if (!fish) return current;
        caught = fish;
        return { ...current, life: worldActivity(current.life, { type: 'fish', place: location }) };
      },
    });
    if (!saved) return '관찰 기록을 저장하지 못했어요. 다시 시도해 주세요.';
    const line = caught
      ? itemName('fish', caught) + '를 만나고 물로 돌려보냈어요!'
      : '이곳의 물고기는 모두 기록했어요. 다른 물가도 찾아가 보세요.';
    if (place?.id === location) message = line;
    return line;
  }
  async function interact() {
    if (indoors) {
      pet();
      return;
    }
    automatic = false;
    target = null;
    if (support) {
      pet();
      return;
    }
    if (flight) {
      finishFlight();
      return;
    }
    if (resident) {
      const line = residentGreeting(
        living?.greeted ?? false,
        seasonNames[season],
        living?.fish,
        postcards ?? undefined,
        point,
      );
      activity({ type: 'greet' }, line);
      return;
    }
    if (!place) {
      resting = !resting;
      message = resting ? '바람을 느끼며 잠시 쉬어요.' : '다시 산책해요!';
      return;
    }
    const destination = place;
    if (
      await commit({
        kind: 'edit',
        apply: (current) => ({
          ...current,
          postcards: PLACES.filter(
            (p) => p.id === destination.id || current.postcards.includes(p.id),
          ).map((p) => p.id),
        }),
      })
    )
      message = destination.name + ' 엽서를 우리 여행 앨범에 남겼어요!';
  }

  function beginOrbit(event: PointerEvent) {
    if (!voxel || indoors || menuOpen || bagOpen || event.button !== 0) return;
    if (event.pointerType === 'touch') {
      sceneTouches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      capture(event);
      if (sceneTouches.size >= 2) {
        drag = null;
        skipClick = true;
        const span = touchSpan();
        pinch = span > 0 ? { span, zoom } : null;
        return;
      }
    }
    if (drag) return;
    skipClick = false;
    drag = {
      x: event.clientX,
      y: event.clientY,
      yaw,
      pitch: pitchOffset,
      pointer: event.pointerId,
    };
    if (event.pointerType !== 'touch') capture(event);
  }
  function orbit(event: PointerEvent) {
    if (sceneTouches.has(event.pointerId)) {
      sceneTouches.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (sceneTouches.size >= 2) {
        const span = touchSpan();
        if (span > 0) {
          if (pinch) zoom = pinchZoom(pinch.zoom, pinch.span, span);
          // Rebase at each sample, including at a clamp, so reversing immediately zooms.
          pinch = { span, zoom };
        }
        return;
      }
    }
    if (!drag || event.pointerId !== drag.pointer) return;
    const delta = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (Math.hypot(delta, dy) > 5) skipClick = true;
    if (skipClick) {
      orbiting = true;
      yaw = (((drag.yaw - delta / 110) % 4) + 4) % 4;
      pitchOffset = Math.max(air ? -1.15 : -0.46, Math.min(0.38, drag.pitch + dy / 340));
    }
  }
  function endOrbit(event: PointerEvent) {
    forgetCapture(event);
    const touched = sceneTouches.delete(event.pointerId);
    if (touched && pinch) {
      const span = touchSpan();
      pinch = span > 0 ? { span, zoom } : null;
    }
    if (drag?.pointer !== event.pointerId) return;
    const tap =
      event.type === 'pointerup' &&
      !skipClick &&
      Math.hypot(event.clientX - drag.x, event.clientY - drag.y) <= 5;
    drag = null;
    orbiting = false;
    if (touched || tap) skipClick = true;
    if (tap) touchDestination(event);
  }

  function touchDestination(event: PointerEvent) {
    if (
      flight ||
      indoors ||
      menuOpen ||
      bagOpen ||
      stickId !== null ||
      held.length ||
      !renderedCamera
    )
      return;
    const surface = mapButton?.querySelector<HTMLCanvasElement>('canvas[data-renderer="webgl"]');
    if (!surface) return;
    const rect = surface.getBoundingClientRect();
    const { camera, aspect } = renderedCamera;
    const width = Math.min(rect.width, rect.height * aspect);
    const height = width / aspect;
    if (width <= 0 || height <= 0) return;
    const u = (event.clientX - rect.left - (rect.width - width) / 2) / width;
    const v = (event.clientY - rect.top - (rect.height - height) / 2) / height;
    const exact = groundPointAtScreen(camera, u, v, aspect);
    if (!exact) return;
    const goal = groundTile(exact);
    const from = groundPosition ?? point;
    if (!groundLineClear(from, exact) && walkToward(point, goal) === point) {
      message = '그곳까지 걸어갈 길이 없어요.';
      return;
    }
    automatic = false;
    resting = false;
    target = goal;
    preciseTarget = exact;
    routeWaypoint = null;
    routeGoal = null;
    const bounds = mapButton!.getBoundingClientRect();
    tapMark = {
      x: event.clientX - bounds.left,
      y: event.clientY - bounds.top,
      id: ++tapId,
      goal: exact,
    };
    clearTimeout(tapTimer);
    tapTimer = setTimeout(() => (tapMark = null), 1100);
    message = '선택한 곳으로 걸어가요!';
  }
  function mapClick(event: MouseEvent) {
    if (skipClick) {
      skipClick = false;
      return;
    }
    if (event.detail === 0 || !voxel) interact();
  }

  function keys(event: KeyboardEvent) {
    if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
    const key = event.key.toLowerCase();
    if (event.code === 'Space' && voxel && !indoors && !flight) {
      event.preventDefault();
      if (!event.repeat) jump();
      return;
    }
    if (key === 'f' || key === 'ㄹ') {
      event.preventDefault();
      if (!event.repeat) toggleFlight(true);
      return;
    }
    if (key === 'e' || key === 'ㄷ') {
      event.preventDefault();
      if (!event.repeat) interact();
      return;
    }
    if (key === 'q' || key === 'ㅂ') {
      event.preventDefault();
      if (!event.repeat && voxel) rotateCamera(1);
      return;
    }
    if (air && (key === 'r' || key === 'v' || key === 'ㄱ' || key === 'ㅍ')) {
      event.preventDefault();
      if (!event.repeat) {
        const before = climbInput.value();
        altitudeGoal = null;
        levelFlight = true;
        climbInput.press('key:' + (event.code || key), key === 'r' || key === 'ㄱ' ? 1 : -1);
        const climb = climbInput.value();
        if (climb !== before && climb !== 0) advanceAir([], 0.05, climb);
      }
      return;
    }
    const direction = directionForKey(key) ?? directionForKey(event.key);
    if (!direction) return;
    event.preventDefault();
    if (!event.repeat) pressDirection(direction, 'key:' + (event.code || key));
  }

  function keyup(event: KeyboardEvent) {
    const key = event.key.toLowerCase();
    release('key:' + (event.code || key));
    climbInput.release('key:' + (event.code || key));
  }
  const miniMap = miniMapPaths(WORLD_MAP);
  function travelTo(value: string) {
    const goal = PLACES.find((item) => item.id === value);
    if (!goal || flight || support || indoors) return;
    automatic = false;
    preciseTarget = null;
    routeWaypoint = null;
    routeGoal = null;
    target = { x: goal.x, y: goal.y };
    message = goal.name + '까지 길을 따라 이동해요. 직접 조작하면 취소돼요.';
    mapButton?.focus({ preventScroll: true });
  }

  function pet() {
    if (flight) return;
    automatic = false;
    target = null;
    affection += 1;
    clearTimeout(affectionTimer);
    affectionTimer = setTimeout(() => (affection = 0), 1500);
    message = '호봉이가 기분 좋게 날개를 흔들어요.';
  }
  async function observe() {
    if (!place || flight) return;
    automatic = false;
    target = null;
    resting = true;
    const destination = place;
    const id: SceneryId = `${destination.id}:${season}`;
    if (
      await commit({
        kind: 'edit',
        apply: (current) => ({
          ...current,
          scenery: SCENERY_IDS.filter((item) => item === id || current.scenery.includes(item)),
        }),
      })
    )
      message = destination.scenery;
  }

  function rememberTravel() {
    automatic = false;
    target = null;
    if (onremember) message = onremember();
  }

  function home() {
    indoors = false;
    clearTimeout(affectionTimer);
    affection = 0;
    target = null;
    groundPosition = null;
    point = { ...SPAWN };
    support = null;
    expedition = false;
    flight = null;
    air = null;
    approach = null;
    jumpHeight = 0;
    jumpVelocity = 0;
    lastJump = -Infinity;
    clearInput();
    automatic = false;
    resting = false;
    message = '바람의 둥지로 돌아왔어요.';
  }
</script>

{#snippet content()}
  <div
    class="stack wide world"
    class:full-view={fullView}
    bind:this={worldElement}
    data-world-fullscreen={fullView}
  >
    <button
      type="button"
      class="world-map"
      bind:this={mapButton}
      class:night
      data-autofocus
      data-world-x={point.x}
      data-world-y={point.y}
      data-flight={flight !== null}
      data-landing={approach !== null}
      data-support={support?.id ?? 'ground'}
      data-expedition={expedition}
      data-jump-height={jumpHeight}
      data-altitude={air?.altitude ?? support?.top ?? 0}
      data-season={season}
      data-voxel={voxel}
      data-indoors={indoors}
      data-camera-zoom={zoom}
      data-ground-x={groundPosition?.x ?? point.x}
      data-ground-y={groundPosition?.y ?? point.y}
      aria-label="탐험 지도. 위치 {point.x}, {point.y}. 터치로 이동, 두 손가락으로 확대, 방향키로 이동, Enter로 상호작용"
      onkeydown={keys}
      onkeyup={keyup}
      onblur={() => {
        directionInput.clearKeys();
        climbInput.clearKeys();
        held = directionInput.directions();
        if (!held.length) nextWalkAt = 0;
      }}
      onpointerdown={beginOrbit}
      onpointermove={orbit}
      onpointerup={endOrbit}
      onpointercancel={endOrbit}
      onlostpointercapture={endOrbit}
      onclick={mapClick}
    >
      {#if voxel}
        <WorldThreeScene
          look={adventureLook}
          point={air ?? groundPosition ?? point}
          altitude={air?.altitude ?? 1.7}
          {jumpHeight}
          {support}
          {residentPoint}
          residentResting={residentActivity === '강가에서 휴식'}
          residentEngaged={resident && flight === null}
          {affection}
          arrival={arriving}
          {indoors}
          {season}
          {living}
          {night}
          {celestial}
          {weather}
          flying={flight !== null}
          {resting}
          {yaw}
          {pitchOffset}
          cameraDirect={orbiting}
          {quality}
          onCameraAngle={reportCameraAngle}
          onCameraFrame={reportCameraFrame}
          {zoom}
        />
      {:else}
        <span
          class="scene"
          data-season={season}
          style:transform={`translate(${cameraX}%, ${cameraY}%) scale(${zoom})`}
          aria-hidden="true"
        >
          <span
            class="tiles"
            style:grid-template-columns={'repeat(' + WORLD_WIDTH + ', minmax(0, 1fr))'}
            style:grid-template-rows={'repeat(' + WORLD_HEIGHT + ', minmax(0, 1fr))'}
          >
            {#each WORLD_MAP as row, y (y)}
              {#each [...row] as tile, x (x)}
                {@const landmark = placeAt({ x, y })}
                <span
                  class="tile"
                  class:tree={tile === '#'}
                  class:water={tile === '~'}
                  class:path={tile === '='}
                  class:bridge={tile === '+'}
                >
                  {#if landmark?.id === 'home'}
                    <span class="house" data-decor={living?.decoration ?? 'plain'}>⌂</span>
                  {:else if landmark?.id === 'garden'}
                    <span class="landmark">{living?.garden === 'bloom' ? '❀' : '✿'}</span>
                  {:else if landmark}
                    <span class="landmark">{landmark.mark}</span>
                  {:else if x === residentPoint.x && y === residentPoint.y}
                    <span class="resident">솔</span>
                  {/if}
                </span>
              {/each}
            {/each}
          </span>
          <span
            class="traveler"
            class:resting
            class:flying={flight !== null}
            style:left={((point.x + 0.5) / WORLD_WIDTH) * 100 + '%'}
            style:top={((point.y + 0.5) / WORLD_HEIGHT) * 100 + '%'}
            aria-hidden="true"
          >
            <Sprite
              look={adventureLook}
              scale={1}
              animate={false}
              pose={{ smile: resting || flight !== null }}
            />
          </span>
        </span>
      {/if}
      {#if tapMark}
        {#key tapMark.id}
          <span
            class="destination-mark"
            data-destination-x={tapMark.goal.x}
            data-destination-y={tapMark.goal.y}
            style:left={tapMark.x + 'px'}
            style:top={tapMark.y + 'px'}
            aria-hidden="true"
          >
            <span></span><small>{tapMark.goal.x.toFixed(1)}, {tapMark.goal.y.toFixed(1)}</small>
          </span>
        {/key}
      {/if}
      {#if weather && !indoors}
        <span
          class="weather-veil"
          class:weather-veil-fallback={voxel}
          data-weather={weatherType}
          style:--cloud={weather.cloud / 100}
          aria-hidden="true"
        ></span>
      {/if}
      <span class="scene-hud" aria-hidden="true">
        <span class="scene-location">
          {indoors ? '우리 집 안' : (place?.name ?? '바람의 마을')}
        </span>
        <span class="scene-mode">
          {support ? support.name + ' 휴식' : flight ? '비행 중' : resting ? '휴식 중' : '탐험 중'}
          {air
            ? ' · ' + air.altitude.toFixed(1) + 'm'
            : support
              ? ' · ' + support.top.toFixed(1) + 'm'
              : ''}
          {#if air && expedition}
            {@const ridge = MOUNTAIN_SITES.reduce((a, b) =>
              Math.hypot(a.x - air!.x, a.y - air!.y) <= Math.hypot(b.x - air!.x, b.y - air!.y)
                ? a
                : b,
            )}
            <small>
              {ridge.name} · {Math.round(Math.hypot(ridge.x - air.x, ridge.y - air.y))}m · x {ridge.x.toFixed(
                1,
              )} / y {ridge.y.toFixed(1)}
            </small>
          {/if}
        </span>
      </span>
      {#if !indoors}
        <span class="mini-map" aria-hidden="true">
          <span class="map-compass"><span class="compass-arrow">▲</span> N</span>
          <svg viewBox="0 0 {WORLD_WIDTH} {WORLD_HEIGHT}">
            {#each miniMap as layer (layer.fill)}
              <path d={layer.d} fill={layer.fill} />
            {/each}
            <circle cx={residentPoint.x + 0.5} cy={residentPoint.y + 0.5} r="0.38" fill="#f6b986" />
            {#each PLACES as item (item.id)}
              <circle cx={item.x + 0.5} cy={item.y + 0.5} r="0.32" fill="#fff1bc" />
            {/each}
            <circle
              cx={(air?.x ?? support?.x ?? groundPosition?.x ?? point.x) + 0.5}
              cy={(air?.y ?? support?.y ?? groundPosition?.y ?? point.y) + 0.5}
              r="0.56"
              fill="#fff"
              stroke="#503b31"
              stroke-width="0.22"
            />
          </svg>
        </span>
      {/if}
    </button>
    <div class="game-top">
      {#if !independent}
        <button type="button" class="game-chip" aria-label="닫기" onclick={closeWorld}>‹ 홈</button>
      {/if}
      <div class="game-name">
        <strong>호봉월드</strong><small>
          {indoors ? '우리 집' : (place?.name ?? '바람의 마을')}
        </small>
      </div>
      <button type="button" class="game-chip" aria-expanded={menuOpen} onclick={toggleMenu}>
        {menuOpen ? '닫기 메뉴' : '메뉴 ☰'}
      </button>
      <button type="button" class="game-chip" aria-expanded={bagOpen} onclick={toggleBag}>
        🎒 가방 {inventory.owned.length}
      </button>
    </div>
    <div class="weather-panel" aria-label="현지 날씨">
      {#if region}<small>{regionOf(region.region)?.name} · 플레이 지역</small>{/if}
      {#if weather}
        <button type="button" class="game-chip" onclick={requestWeather}>
          {weatherNames[weatherType]} · {Math.round(weather.temperature)}°C
        </button>
        <small>
          Open-Meteo · {new Date(weather.updated).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </small>
        <button type="button" class="game-chip" onclick={disableWeather}>연동 끄기</button>
      {:else if liveWeather}
        <button type="button" class="game-chip" disabled={weatherLoading} onclick={requestWeather}>
          {weatherLoading ? '날씨 확인 중…' : weatherError ? '날씨 다시 연결' : '현지 날씨 연결'}
        </button>
        <small>
          {weatherError ? '위치 권한 또는 연결을 확인해 주세요.' : '선택한 지역의 대표 좌표로 조회'}
        </small>
        {#if weatherEnabled}
          <button type="button" class="game-chip" onclick={disableWeather}>연동 끄기</button>
        {/if}
      {:else}
        <small>
          {previewNight === null ? `실제 시간 · ${skyRegionName} 기준` : '풍경 미리보기'} · {night
            ? '밤'
            : '낮'}
        </small>
      {/if}
    </div>
    <button
      type="button"
      class="joystick"
      aria-label="이동 조이스틱"
      disabled={indoors || menuOpen || bagOpen || (!!flight && !air)}
      onpointerdown={startStick}
      onpointermove={updateStick}
      onpointerup={stopStick}
      onpointercancel={stopStick}
      onlostpointercapture={stopStick}
    >
      <span class="stick-ring"></span>
      <span class="stick-knob" style:transform={`translate(${stick.x * 36}%, ${stick.y * 36}%)`}
      ></span>
    </button>
    <div class="game-actions">
      {#if air}
        <AltitudeControls
          altitude={air.altitude}
          target={altitudeGoal}
          hold={levelFlight}
          readout={instruments}
          landing={approach !== null}
          onaltitude={(value) => {
            levelFlight = true;
            altitudeGoal = value;
          }}
          onlevel={holdAltitude}
          oncamera={() => {
            altitudeGoal = null;
            levelFlight = false;
          }}
        />
      {:else if voxel && !indoors}
        <button type="button" class="game-action" onclick={jump}>점프</button>
      {/if}
      <button
        type="button"
        class="game-action"
        disabled={indoors}
        onclick={() => toggleFlight(true)}
      >
        {approach ? '착륙 중' : flight ? '착지 (F)' : '비행 (F)'}
      </button>
      {#if nearbySite && !approach}<button type="button" class="game-chip" onclick={finishFlight}>
          {nearbySite.name}에 착지
        </button>{/if}
      {#if air && !expedition && !approach}<button
          type="button"
          class="game-chip"
          onclick={() => {
            expedition = true;
            if (air) air = { ...air, expedition: true };
            message = '동쪽과 서쪽 산마루까지 비행할 수 있어요.';
          }}
        >
          산악 탐험
        </button>{/if}
      <button type="button" class="game-action action-main" onclick={interact}>
        {approach ? '활공 착륙 중' : flight ? '내려가기' : '교감 (E)'}
      </button>
      {#if voxel && place?.id === 'home' && !flight && !menuOpen}
        <button type="button" class="game-chip" onclick={toggleRoom}>
          {indoors ? '집 밖으로' : '집 입장'}
        </button>
      {/if}
      <button type="button" class="game-chip" onclick={resetCamera}>카메라 리셋</button>
    </div>
    <div class="game-toast" aria-hidden="true">
      {saveError || (!snapshot.writable && snapshot.notice) || message}
    </div>
    <div class="game-menu" hidden={!bagOpen} aria-label="가방 패널">
      <div class="menu-head">
        <strong>🎒 가방 · 장착</strong>
        <button type="button" class="btn" onclick={toggleBag}>가방 닫기</button>
      </div>
      <WorldAdventure
        {inventory}
        place={flight || indoors ? null : (place?.id ?? null)}
        writable={snapshot.writable}
        ondiscover={collectAdventure}
        onequip={equipAdventure}
        canTravel={!flight && !support && !indoors}
        ontravel={(id) => {
          toggleBag();
          travelTo(id);
        }}
      />
      {#if snapshot.notice || saveError}<p class="note warn" role="status">
          {saveError || snapshot.notice}
        </p>{/if}
    </div>
    <div class="game-menu" hidden={!menuOpen} aria-label="월드 메뉴">
      <div class="menu-head">
        <strong>월드 메뉴</strong><button type="button" class="btn" onclick={toggleMenu}>
          게임 계속
        </button>
      </div>
      <RegionPanel />
      <CommunityPanel region={region?.region} journey={snapshot.data} />
      <div class="row wrap">
        <button type="button" class="btn" bind:this={fullButton} onclick={toggleFullscreen}>
          {nativeFull ? '브라우저 전체 화면 종료' : '브라우저 전체 화면'}
        </button>
        <button type="button" class="btn" onclick={resetCamera}>기본 시점</button>
      </div>
      <div class="world-controls">
        <div class="directions" aria-label="이동 버튼">
          {#each controls as control (control.direction)}
            <button
              type="button"
              class="btn"
              class:up={control.direction === 'up'}
              disabled={indoors}
              aria-label={control.label + ' 이동'}
              onpointerdown={(event) => pointerDirection(event, control.direction)}
              onpointerup={endDirection}
              onpointercancel={endDirection}
              onlostpointercapture={endDirection}
              onclick={(event) => {
                if (event.detail === 0) move(control.direction);
              }}
            >
              {control.mark}
            </button>
          {/each}
        </div>
        <div class="stack">
          <button type="button" class="btn primary" onclick={interact}>
            {actionLabel}
          </button>
          <button type="button" class="btn" onclick={home}>둥지로 돌아가기</button>
          <button
            type="button"
            class="btn"
            aria-pressed={night}
            onclick={() => (previewNight = !night)}
          >
            {night ? '낮 풍경 보기' : '밤 풍경 보기'}
          </button>
          <button
            type="button"
            class="btn"
            aria-pressed={previewNight === null && !manualSeason}
            onclick={() => {
              previewNight = null;
              manualSeason = false;
              nowUtc = Date.now();
              season = seasonAt(
                nowUtc,
                regionOf(region?.region)?.lon,
                regionOf(region?.region)?.lat,
              );
            }}
          >
            실제 시간·계절 연동
          </button>
        </div>
      </div>

      <div class="row wrap world-status">
        <strong>{place?.name ?? '강변 산책길'}</strong>
        <span class="tag blue">엽서 {postcards?.length ?? 0}/{PLACES.length}</span>
        {#if target}
          <button type="button" class="btn" onclick={() => (target = null)}>길 안내 취소</button>
        {/if}
      </div>
      <p class="note" role="status">{message}</p>
      {#if snapshot.notice || saveError}<p class="note warn" role="status">
          {saveError || snapshot.notice}
        </p>{/if}
      <div class="row wrap world-quiet">
        <button
          type="button"
          class="btn"
          disabled={audioPending}
          aria-pressed={sound}
          onclick={toggleSound}
        >
          {sound ? '환경음 끄기' : '환경음 켜기'}
        </button>
        {#if voxel && place?.id === 'home' && !flight}
          <button type="button" class="btn" onclick={toggleRoom}>
            {indoors ? '집 밖으로 나가기' : '집 안으로 들어가기'}
          </button>
        {/if}
        {#if actionLabel !== '호봉이 쓰다듬기'}
          <button type="button" class="btn" disabled={flight !== null} onclick={pet}>
            호봉이 쓰다듬기
          </button>
        {/if}
        <button
          type="button"
          class="btn"
          disabled={!place || flight !== null || !snapshot.writable}
          onclick={observe}
        >
          함께 풍경 감상
        </button>
        <span class="cap muted">계절 풍경 {scenery?.length ?? 0}/{SCENERY_IDS.length}</span>
      </div>
      <p class="cap muted">
        {voxel ? '화면 기준 이동' : '지도 기준 이동'} · WASD·방향키 / Space 점프(두 번 이륙) / F 비행·착지
        / E 교감 / Q 또는 마우스 드래그 회전
      </p>
      {#if air}
        <p class="cap muted">
          고도 슬라이더 또는 R/V로 상승·하강해요. 수평 유지로 현재 고도를 지키고, 카메라 연동을
          선택하면 이동 중 시선에 따라 상승·하강해요. 낮게 내려오면 안전한 곳에 자동 착륙해요.
        </p>
      {/if}
      <label class="row travel-select">
        목적지 길 안내
        <select
          class="input"
          disabled={flight !== null || indoors}
          value=""
          onchange={(e) => {
            travelTo(e.currentTarget.value);
            e.currentTarget.value = '';
          }}
        >
          <option value="">어디로 갈까요?</option>
          {#each PLACES as item (item.id)}
            <option value={item.id}>{item.name}</option>
          {/each}
        </select>
      </label>
      <div class="row wrap">
        <button
          type="button"
          class="btn"
          aria-pressed={voxel}
          onclick={() => {
            indoors = false;
            arriving = false;
            clearInput();
            renderedAngle = cameraAngle(0);
            renderedCamera = null;
            if (support || expedition) home();
            voxel = !voxel;
            groundPosition = null;
            preciseTarget = null;
            routeWaypoint = null;
            routeGoal = null;
          }}
        >
          {voxel ? '2D 지도 보기' : '입체 월드 보기'}
        </button>
        {#if voxel}
          <button
            type="button"
            class="btn"
            aria-pressed={zoom > 2}
            onclick={() => (zoom = zoom > 2 ? 1.5 : 2.5)}
          >
            {zoom > 2 ? '기본 카메라' : '호봉이 가까이 보기'}
          </button>
          <button type="button" class="btn" onclick={() => rotateCamera(-1)}>왼쪽 회전</button>
          <button type="button" class="btn" onclick={() => rotateCamera(1)}>카메라 회전</button>
          <button type="button" class="btn" onclick={resetCamera}>시점 초기화</button>
          <label class="row">
            그래픽 품질
            <select class="input" bind:value={quality}>
              <option value="auto">자동</option>
              <option value="low">가벼움</option>
              <option value="balanced">균형</option>
              <option value="high">높음</option>
            </select>
          </label>
        {/if}
        <button type="button" class="btn" disabled={indoors} onclick={() => toggleFlight()}>
          {flight ? '착지' : '활공 시작'}
        </button>
        {#if !flight}
          <button type="button" class="btn" disabled={indoors} onclick={() => toggleFlight(true)}>
            자유 비행
          </button>
        {/if}
        <button
          type="button"
          class="btn"
          aria-pressed={zoom > 1}
          onclick={() => (zoom = zoom > 1 ? 1 : 1.5)}
        >
          {zoom > 1 ? '전체 지도' : '카메라 확대'}
        </button>
        <button
          type="button"
          class="btn"
          aria-pressed={automatic}
          disabled={flight !== null || indoors}
          onclick={() => {
            target = null;
            automatic = !automatic;
          }}
        >
          {automatic ? '직접 조작' : '자동 산책'}
        </button>
        <label class="row">
          계절
          <select class="input" bind:value={season} onchange={() => (manualSeason = true)}>
            {#each SEASONS as item (item)}
              <option value={item}>{seasonNames[item]}</option>
            {/each}
          </select>
        </label>
      </div>
      {#if !flight}
        {#if place?.id === 'home'}
          <div class="well stack">
            <strong>우리의 작은 집</strong>
            <label class="stack">
              집 꾸미기
              <select
                class="input"
                disabled={!snapshot.writable}
                value={living?.decoration ?? 'plain'}
                onchange={(event) =>
                  activity(
                    { type: 'decorate', value: event.currentTarget.value as Decoration },
                    '우리 집을 새롭게 꾸몄어요!',
                  )}
              >
                {#each DECORATIONS as item (item)}
                  <option value={item}>{itemName('decor', item)}</option>
                {/each}
              </select>
            </label>
          </div>
        {:else if place?.id === 'garden'}
          <div class="well stack">
            <strong>정원 · {gardenNames[living?.garden ?? 'empty']}</strong>
            <button
              type="button"
              class="btn"
              disabled={!snapshot.writable || living?.garden === 'bloom'}
              onclick={() => activity({ type: 'garden' }, '우리 정원을 함께 돌봤어요!')}
            >
              {living?.garden === 'empty' ? '씨앗 심기' : '물 주기'}
            </button>
          </div>
        {:else if place?.water}
          {@const location = place.id}
          {#key location}
            <WorldFishing
              count={living?.fish.length ?? 0}
              available={fishAt(location, living?.fish ?? []).length}
              disabled={!snapshot.writable}
              oncatch={() => catchFish(location)}
            />
          {/key}
        {/if}
      {/if}
      {#if onremember}
        <button type="button" class="btn" onclick={rememberTravel}>오늘의 여행 추억 남기기</button>
      {/if}
      {#if extraMenu}{@render extraMenu()}{/if}
      <WorldJourneyPanel
        {snapshot}
        refresh={refreshJourney}
        commit={async (change) => ((await commit(change)) ? '' : saveError)}
      />
      <details class="stack">
        <summary>생활 도감</summary>
        <p>정원: {gardenNames[living?.garden ?? 'empty']}</p>
        <p>물고기 관찰: {living?.fish.length ?? 0}/3</p>
        <ul class="postcards">
          {#each WORLD_ITEMS.filter((item) => item.kind === 'fish') as fish (fish.id)}
            {@const found = living?.fish.some((key) => key === fish.key)}
            <li class:collected={found}>
              <strong>{fish.name} · {found ? '관찰 완료' : '미발견'}</strong>
              <span class="cap">{fish.desc}</span>
              <span class="cap">
                서식지: {PLACES.filter((p) => fish.habitat.includes(p.id))
                  .map((p) => p.name)
                  .join(' · ')}
              </span>
            </li>
          {/each}
        </ul>
        <p>
          솔잎 주민: {living?.greeted ? '인사를 나눴어요' : '아직 만나지 않았어요'} · {residentActivity}
        </p>
        {#if living === null}<p class="note">생활 기록을 읽지 못했어요. 덮어쓰지 않아요.</p>{/if}
      </details>
      <details class="stack">
        <summary>계절 풍경 수첩 ({scenery?.length ?? 0}/{SCENERY_IDS.length})</summary>
        {#if scenery === null}
          <p class="note">풍경 기록을 읽지 못했어요. 기존 값은 덮어쓰지 않아요.</p>
        {/if}
        {#each PLACES as destination (destination.id)}
          <div class="row wrap">
            <strong>{destination.name}</strong>
            {#each SEASONS as item (item)}
              <span class="tag" class:seen={scenery?.includes(`${destination.id}:${item}`)}>
                {seasonNames[item]}
                {scenery?.includes(`${destination.id}:${item}`) ? '✓' : '·'}
              </span>
            {/each}
          </div>
        {/each}
        <p class="cap muted">언제든 원하는 계절을 골라 산책하세요. 보상이나 출석 의무는 없어요.</p>
      </details>
      <details class="stack">
        <summary>여행 앨범 ({postcards?.length ?? 0}/{PLACES.length})</summary>
        {#if postcards === null}
          <p class="note">저장된 여행 기록을 읽을 수 없어요. 기존 값은 덮어쓰지 않아요.</p>
        {/if}
        <ul class="postcards">
          {#each PLACES as item (item.id)}
            <li class:collected={postcards?.includes(item.id)}>
              <strong>{item.mark} {item.name}</strong>
              <span class="cap">{postcards?.includes(item.id) ? '발견 완료' : '탐험할 장소'}</span>
            </li>
          {/each}
        </ul>
      </details>
      <p class="cap muted">방향키·WASD 또는 이동 버튼으로 조작해요. 출석 벌점은 없어요.</p>
      <p class="cap muted">엽서는 이 기기에만 저장되며 인사정보·보수·연가와는 무관해요.</p>
    </div>
  </div>
{/snippet}

{#if standalone}
  <section class="world-page stack" aria-labelledby="world-page-title">
    <h1 id="world-page-title" class="world-sr">호봉월드 · 첫 번째 강변</h1>
    {@render content()}
  </section>
{:else}
  <Modal title="호봉월드 · 첫 번째 강변" icon="icon-heart" {onclose} wide>
    {@render content()}
  </Modal>
{/if}

<style>
  .world.full-view {
    position: fixed;
    inset: 0;
    z-index: 1000;
    width: 100%;
    max-width: none;
    height: 100vh;
    height: 100dvh;
    margin: 0;
    padding: 0;
    overflow: hidden;
    background: #19352f;
    display: block;
    isolation: isolate;
    overscroll-behavior: none;
  }
  .world.full-view .world-map {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border: 0;
    border-radius: 0;
    aspect-ratio: auto;
    touch-action: none;
  }
  .world.full-view .scene-hud {
    display: none;
  }
  .world.full-view .mini-map {
    top: calc(66px + env(safe-area-inset-top));
    right: calc(12px + env(safe-area-inset-right));
    width: clamp(85px, 16vw, 150px);
  }
  .weather-panel {
    position: absolute;
    z-index: 4;
    top: calc(66px + env(safe-area-inset-top));
    left: calc(12px + env(safe-area-inset-left));
    display: grid;
    justify-items: start;
    gap: 4px;
    max-width: 42%;
    color: white;
    text-shadow: 0 1px 4px #203528;
  }
  .weather-panel small {
    font-size: 10px;
    background: #203e38c9;
    border-radius: 8px;
    padding: 3px 6px;
  }
  .weather-veil {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: rgb(90 100 120 / calc(var(--cloud) * 0.22));
  }
  .world-map:has(:global(canvas[data-renderer='webgl'])) .weather-veil-fallback {
    display: none;
  }
  .weather-veil[data-weather='fog'] {
    background: #d6dce67a;
  }
  .weather-veil[data-weather='rain'],
  .weather-veil[data-weather='storm'] {
    background:
      repeating-linear-gradient(
        110deg,
        transparent 0 28px,
        #d7ebff63 29px 30px,
        transparent 31px 52px
      ),
      #53657a40;
    background-size: 100px 120px;
    animation: weather-fall 0.65s linear infinite;
  }
  .weather-veil[data-weather='snow'] {
    background: radial-gradient(circle, #fff9 1.5px, transparent 2.5px), #d4e4f12b;
    background-size: 27px 37px;
    animation: weather-fall 3s linear infinite;
  }
  @keyframes weather-fall {
    to {
      background-position: 27px 120px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .weather-veil {
      animation: none !important;
    }
  }
  .game-top {
    position: absolute;
    z-index: 4;
    top: calc(10px + env(safe-area-inset-top));
    left: calc(12px + env(safe-area-inset-left));
    right: calc(12px + env(safe-area-inset-right));
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
    pointer-events: none;
  }
  .game-name {
    display: grid;
    text-align: center;
    color: white;
    text-shadow: 0 1px 5px #203528;
  }
  .game-name small {
    font-size: 11px;
  }
  .game-chip,
  .game-action {
    pointer-events: auto;
    touch-action: none;
    color: #fff;
    border: 1px solid #ffffff65;
    background: #203e38c9;
    border-radius: 22px;
    padding: 8px 12px;
    min-height: 44px;
    font:
      600 12px system-ui,
      sans-serif;
    backdrop-filter: blur(8px);
  }
  .game-action {
    min-width: 72px;
    min-height: 54px;
    border-radius: 28px;
  }
  .action-main {
    background: #ece1afdc;
    color: #2a473b;
  }
  .joystick {
    position: absolute;
    z-index: 3;
    left: calc(18px + env(safe-area-inset-left));
    bottom: calc(26px + env(safe-area-inset-bottom));
    width: clamp(110px, 27vw, 150px);
    aspect-ratio: 1;
    border-radius: 50%;
    border: 1px solid #ffffff70;
    background: #27463d72;
    touch-action: none;
    padding: 0;
    display: grid;
    place-items: center;
  }
  .stick-ring {
    position: absolute;
    inset: 12%;
    border-radius: 50%;
    border: 1px solid #ffffff40;
    pointer-events: none;
  }
  .stick-knob {
    width: 52%;
    aspect-ratio: 1;
    border-radius: 50%;
    background: #e8efdbbd;
    border: 1px solid #ffffffa0;
    pointer-events: none;
    box-shadow: 0 2px 8px #152b2470;
  }
  .game-actions {
    position: absolute;
    z-index: 3;
    right: calc(16px + env(safe-area-inset-right));
    bottom: calc(26px + env(safe-area-inset-bottom));
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 8px;
  }
  .game-toast {
    position: absolute;
    bottom: calc(8px + env(safe-area-inset-bottom));
    left: 50%;
    transform: translateX(-50%);
    width: min(90%, 420px);
    text-align: center;
    font:
      12px system-ui,
      sans-serif;
    color: white;
    text-shadow:
      0 1px 5px #19352f,
      0 1px 5px #19352f;
    pointer-events: none;
  }
  .destination-mark {
    position: absolute;
    z-index: 2;
    pointer-events: none;
    display: grid;
    justify-items: center;
    transform: translate(-50%, -50%);
    color: white;
    text-shadow: 0 1px 3px #162f29;
  }
  .destination-mark span {
    width: 34px;
    height: 34px;
    border: 2px solid #fff2ad;
    border-radius: 50%;
    background: #d7f1c740;
    box-shadow: 0 0 12px #d9ffb2;
    animation: destination-pulse 1.1s ease-out both;
  }
  .destination-mark small {
    font-size: 10px;
    white-space: nowrap;
  }
  @keyframes destination-pulse {
    0% {
      transform: scale(0.45);
      opacity: 1;
    }
    45% {
      transform: scale(1.15);
      opacity: 1;
    }
    100% {
      transform: scale(1.5);
      opacity: 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .destination-mark span {
      animation: none;
    }
  }
  .game-menu {
    position: absolute;
    z-index: 5;
    top: calc(62px + env(safe-area-inset-top));
    right: calc(8px + env(safe-area-inset-right));
    bottom: calc(8px + env(safe-area-inset-bottom));
    width: min(390px, calc(100% - 16px - env(safe-area-inset-left) - env(safe-area-inset-right)));
    overflow-y: auto;
    overscroll-behavior: contain;
    padding: 12px;
    background: var(--panel);
    color: var(--ink);
    border-radius: 16px;
    box-shadow: 0 8px 40px #152b2480;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .game-menu[hidden] {
    display: none;
  }
  .menu-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 8px;
  }
  .world-sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  :global(html:has(.world.full-view)),
  :global(body:has(.world.full-view)) {
    overflow: hidden;
    overscroll-behavior: none;
  }
  :global(.modal:has(.world.full-view)) {
    transform: none !important;
    animation: none !important;
    overflow: visible !important;
  }
  :global(.modal:has(.world.full-view) .win-body) {
    overflow: visible !important;
  }
  :global(.modal:has(.world.full-view) > .win-title) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  :global(.modal:has(.world.full-view) > .win-title button) {
    display: none;
  }
  @media (orientation: landscape) and (max-height: 600px) {
    .joystick {
      width: clamp(96px, 32vh, 135px);
    }
    .game-actions {
      flex-direction: row;
      align-items: flex-end;
    }
    .game-name strong {
      font-size: 13px;
    }
  }
  .world-page {
    max-width: 1240px;
    margin-inline: auto;
  }
  .world-quiet {
    gap: 8px;
  }
  .seen {
    background: #d3e9d0;
    color: #285c35;
  }
  .travel-select {
    flex-wrap: wrap;
  }
  .world-map {
    touch-action: pan-y;
    display: block;
    position: relative;
    width: 100%;
    aspect-ratio: 5 / 3;
    padding: 0;
    border: 3px solid var(--shadow);
    overflow: hidden;
    background: #92ba73;
    cursor: pointer;
  }
  .scene-hud {
    position: absolute;
    top: 12px;
    left: 12px;
    display: grid;
    gap: 3px;
    padding: 8px 12px;
    background: #203a3be0;
    color: #fff4d6;
    text-align: left;
    border: 1px solid #fff4d655;
    pointer-events: none;
  }
  .scene-location {
    font-size: clamp(12px, 2vw, 17px);
    font-weight: 700;
  }
  .scene-mode {
    font-size: 11px;
  }
  .mini-map {
    position: absolute;
    top: 12px;
    right: 12px;
    display: block;
    width: clamp(66px, 18%, 154px);
    border: 2px solid #fff4d6;
    background: #314d42;
    box-shadow: 0 3px 12px #17282966;
    pointer-events: none;
  }
  .map-compass {
    position: absolute;
    right: 3px;
    top: 3px;
    font: 700 10px sans-serif;
    color: #fff;
    background: #263c36d9;
    padding: 2px 4px;
    border-radius: 3px;
  }
  .compass-arrow {
    display: inline-block;
    transform: rotate(calc(-1 * var(--camera-heading, 0deg)));
  }
  .mini-map svg {
    display: block;
    width: 100%;
    shape-rendering: crispEdges;
  }
  .scene {
    position: absolute;
    inset: 0;
    transform-origin: top left;
  }
  .scene[data-season='summer'] .tile {
    background-color: #83bf69;
  }
  .scene[data-season='autumn'] .tile {
    background-color: #d6b76d;
  }
  .scene[data-season='winter'] .tile {
    background-color: #dce7e8;
  }
  .house,
  .resident {
    display: grid;
    place-items: center;
    width: 84%;
    height: 78%;
    color: #624a38;
    background: #efc78d;
    border: 2px solid #8a593d;
    font-size: clamp(12px, 3vw, 24px);
  }
  .house[data-decor='lantern'] {
    background: #ffe29a;
  }
  .house[data-decor='flowers'] {
    background: #f4b3c6;
  }
  .house[data-decor='books'] {
    background: #bfccd9;
  }
  .resident {
    background: #bce2bc;
  }
  .tiles {
    position: absolute;
    inset: 0;
    display: grid;
  }
  .tile {
    position: relative;
    display: grid;
    place-items: center;
    background: #a1c77b;
    box-shadow: inset 0 0 0 1px #00000008;
  }
  .tile:nth-child(3n) {
    background: #add184;
  }
  .tile.tree {
    background: #658d57;
  }
  .tree::before {
    content: '';
    width: 70%;
    height: 75%;
    background: #315b45;
    clip-path: polygon(50% 0, 100% 60%, 75% 60%, 100% 90%, 0 90%, 25% 60%, 0 60%);
  }
  .tile.water {
    background: #64a9bf;
  }
  .tile.path {
    background: #dfc99b;
  }
  .tile.bridge {
    background: repeating-linear-gradient(90deg, #b58a59 0 18%, #e2be84 18% 22%);
  }
  .landmark {
    display: grid;
    place-items: center;
    width: 76%;
    height: 76%;
    background: #fff0b8;
    color: #624a38;
    border: 2px solid #907048;
    font-size: clamp(12px, 3vw, 23px);
    line-height: 1;
  }
  .night .tiles {
    filter: brightness(0.58) saturate(0.8);
  }
  .traveler {
    position: absolute;
    display: grid;
    place-items: center;
    pointer-events: none;
    transform: translate(-50%, -72%);
    transition:
      left 90ms linear,
      top 90ms linear;
  }
  .traveler.flying {
    transform: translate(-50%, -110%);
    filter: drop-shadow(0 15px 1px #293a3640);
  }
  .traveler.resting {
    transform: translate(-50%, -65%);
  }
  .world-status {
    justify-content: space-between;
  }
  .world-controls {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 9px;
    align-items: center;
  }
  .directions {
    touch-action: none;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 4px;
  }
  .directions .up {
    grid-column: 2 / 3;
  }
  .directions button:nth-child(2) {
    grid-column: 1;
  }
  .directions button {
    min-height: 44px;
    padding-inline: 2px;
  }
  .postcards {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 6px;
    padding: 0;
    list-style: none;
  }
  .postcards li {
    display: grid;
    gap: 4px;
    padding: 8px;
    border: 1px solid var(--shadow);
  }
  .postcards .collected {
    border-color: var(--good);
  }
  @media (max-width: 600px) {
    .world-controls {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    }
    .directions button {
      min-height: 52px;
    }
    .scene-hud {
      top: 6px;
      left: 6px;
      padding: 5px 8px;
    }
    .mini-map {
      top: 6px;
      right: 6px;
    }
    .world-quiet {
      display: flex;
      flex-wrap: wrap;
    }
    .world-quiet button {
      flex: 1 1 auto;
      min-height: 44px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .traveler {
      transition: none;
    }
  }
  :global(html[data-motion='reduced']) .traveler {
    transition: none;
  }
</style>
