import { characterRules as C } from '../../lib/character/rules.ts';
import { resolveLook } from '../../lib/character/look.ts';
import { createBirdRig, skinBird, skinBirdVertices } from '../../lib/game/world-bird-rig.ts';
import { emptyWorldLife } from '../../lib/game/world-life.ts';
import { natureLod } from '../../lib/game/world-nature-lod.ts';
import { worldSceneTerrain } from '../../lib/game/world-terrain.ts';
import { createWorldRenderer } from '../../lib/game/world-webgl.ts';
import {
  benchAltitude,
  benchPreset,
  cpuStats,
  frameStats,
  meshCounts,
  riverCamera,
} from './stats.ts';
import { createAdaptiveQuality, renderSize, type QualityTier } from '../render/quality.ts';

/** Explicit opt-in benchmark. No personal data, saves, network or active-game state. */
export function runRiverBench(target: HTMLElement) {
  const canvas = document.createElement('canvas');
  const preset = benchPreset(location.search);
  const params = new URLSearchParams(location.search);
  const requested = params.get('quality');
  const altitude = benchAltitude(location.search);
  const flight = altitude > 0;
  const synchronized = params.get('sync') === '1';
  const indexed = params.get('indices') !== '0';
  const skin = indexed ? skinBirdVertices : skinBird;
  const qualityMode =
    requested === 'auto' || requested === 'low' || requested === 'balanced' || requested === 'high'
      ? requested
      : null;
  let tier: QualityTier =
    qualityMode === 'low' || qualityMode === 'high' ? qualityMode : 'balanced';
  const cadence = createAdaptiveQuality();
  const transitions: { at: number; tier: QualityTier }[] = [];
  const renderedTiers: Record<QualityTier, number> = { low: 0, balanced: 0, high: 0 };
  function resize() {
    const size = qualityMode ? renderSize(960, 540, 1, tier) : preset;
    canvas.width = size.width;
    canvas.height = size.height;
  }
  resize();
  canvas.style.maxWidth = '100%';
  const result = document.createElement('pre');
  result.id = 'world-bench-result';
  target.replaceChildren(canvas, result);
  const finish = (data: object) => {
    result.textContent = JSON.stringify(data);
  };
  try {
    const engine = createWorldRenderer(canvas);
    if (!engine) {
      finish({ status: 'unsupported', renderer: 'webgl' });
      return;
    }
    const terrain = worldSceneTerrain('spring', emptyWorldLife());
    const nature = natureLod('spring');
    const rig = createBirdRig(resolveLook(C, 'bird', 1, 'work'), C.palette);
    const resident = createBirdRig(resolveLook(C, 'fledgling', 1, 'work'), C.palette);
    engine.terrain(terrain);
    engine.nature(nature);
    const actor = { x: 7.5, y: 3.5, z: flight ? altitude : 0.02, heading: 0 };
    const npc = { x: 5.5, y: 2.5, z: 0.02, heading: 0 };
    const context = canvas.getContext('webgl');
    const gpu = context ? String(context.getParameter(context.RENDERER)) : null;
    const samples: number[] = [];
    const skinSamples: number[] = [];
    const uploadSamples: number[] = [];
    const submitSamples: number[] = [];
    const completionSamples: number[] = [];
    const submittedNature: number[] = [];
    const submittedNatureCalls: number[] = [];
    const submittedClouds: number[] = [];
    let submittedFrames = 0;
    const birdIndices = indexed ? (rig.indices16 ?? undefined) : undefined;
    const neighborIndices = indexed ? (resident.indices16 ?? undefined) : undefined;
    const stillBird = skin(rig, { clip: 'idle', time: 0 });
    const stillNeighbor = skin(resident, { clip: 'idle', time: 0 });
    if (preset.staticPose) {
      engine.companion(stillBird, birdIndices);
      engine.resident(stillNeighbor, neighborIndices);
    }
    // Diagnostic only: read the framebuffer immediately, before the browser clears it.
    if (params.get('fixed') === '1') {
      const phase = 0.42;
      const time = phase * 10;
      const bird = skin(rig, { clip: flight ? 'fly' : 'idle', time });
      const neighbor = skin(resident, { clip: 'idle', time });
      engine.companion(bird, birdIndices);
      engine.resident(neighbor, neighborIndices);
      const camera = riverCamera(phase);
      if (flight) {
        camera.z = actor.z + 0.15;
        camera.pitch = 1.36;
        camera.distance = 7.6;
      }
      try {
        if (!context || !engine.draw(camera, actor, false, time, npc, 1))
          throw new Error('fixed frame not rendered');
        const rgba = new Uint8Array(canvas.width * canvas.height * 4);
        context.readPixels(
          0,
          0,
          canvas.width,
          canvas.height,
          context.RGBA,
          context.UNSIGNED_BYTE,
          rgba,
        );
        if (context.getError() !== context.NO_ERROR) throw new Error('fixed frame GL error');
        let binary = '';
        for (let i = 0; i < rgba.length; i += 8192)
          binary += String.fromCharCode(...rgba.subarray(i, i + 8192));
        finish({
          status: 'ok',
          actorIndexing: canvas.dataset.actorIndexing,
          width: canvas.width,
          height: canvas.height,
          rgba: btoa(binary),
          png: canvas.toDataURL('image/png'),
        });
      } finally {
        engine.dispose();
      }
      return;
    }
    let start: number | null = null;
    let last: number | null = null;
    let previousCpu: [number, number, number] | null = null;
    let counts = meshCounts([]);
    const warmup = 3000;
    const duration = 10000;

    function frame(now: number) {
      try {
        if (document.hidden || context?.isContextLost()) throw new Error('benchmark interrupted');
        start ??= now;
        const elapsed = now - start;
        if (qualityMode && last !== null && now - last < 32 && elapsed < warmup + duration) {
          requestAnimationFrame(frame);
          return;
        }
        const phase = Math.max(0, Math.min(1, (elapsed - warmup) / duration));
        // Only intervals starting after warmup belong to the sample window.
        const measuring = last !== null && last - start >= warmup;
        if (measuring && last !== null && previousCpu) {
          samples.push(now - last);
          skinSamples.push(previousCpu[0]);
          uploadSamples.push(previousCpu[1]);
          submitSamples.push(previousCpu[2]);
        }
        last = now;
        if (qualityMode === 'auto') {
          const next = cadence.observe(now, true);
          if (next) {
            tier = next;
            resize();
            transitions.push({ at: elapsed, tier });
          }
        }
        if (measuring) renderedTiers[tier] += 1;
        const skinStart = performance.now();
        const bird = preset.staticPose
          ? stillBird
          : skin(rig, { clip: flight ? 'fly' : 'idle', time: phase * 10 });
        const neighbor = preset.staticPose
          ? stillNeighbor
          : skin(resident, { clip: 'idle', time: phase * 10 });
        const uploadStart = performance.now();
        if (!preset.staticPose) {
          engine!.companion(bird, birdIndices);
          engine!.resident(neighbor, neighborIndices);
        }
        const submitStart = performance.now();
        const camera = riverCamera(phase);
        if (flight) {
          camera.z = actor.z + 0.15;
          camera.pitch = 1.36;
          camera.distance = 7.6;
        }
        const submitted = engine!.draw(
          camera,
          actor,
          false,
          phase * 10,
          npc,
          tier === 'high' ? 2 : tier === 'low' ? 0 : 1,
        );
        const submitEnd = performance.now();
        if (!submitted) throw new Error('draw not submitted');
        if (previousCpu === null && context && context.getError() !== context.NO_ERROR)
          throw new Error('WebGL draw error');
        if (measuring) submittedFrames += 1;
        if (synchronized && context) {
          context.finish();
          if (measuring) completionSamples.push(performance.now() - submitStart);
        }
        previousCpu = [uploadStart - skinStart, submitStart - uploadStart, submitEnd - submitStart];
        const natureTriangles = Number(canvas.dataset.natureTriangles ?? nature.fullCount / 3);
        counts = meshCounts([
          terrain.length,
          nature.fullCount * 6,
          rig.indices.length * 6,
          resident.indices.length * 6,
        ]);
        if (measuring) {
          submittedNature.push(natureTriangles);
          const natureCalls = Number(canvas.dataset.natureDrawCalls ?? NaN);
          if (Number.isFinite(natureCalls)) submittedNatureCalls.push(natureCalls);
          const cloudTriangles = Number(canvas.dataset.cloudTriangles ?? NaN);
          if (Number.isFinite(cloudTriangles)) submittedClouds.push(cloudTriangles);
        }
        if (elapsed < warmup + duration) requestAnimationFrame(frame);
        else {
          engine!.dispose();
          finish({
            status: 'ok',
            scene: flight ? `flight-${altitude}m-v1` : 'river-v1',
            cloudTriangles: cpuStats(submittedClouds),
            submittedFrames,
            natureTriangles: cpuStats(submittedNature),
            natureDrawCalls: cpuStats(submittedNatureCalls),
            fullNatureTriangles: nature.fullCount / 3,
            synchronized,
            completionMs: synchronized ? cpuStats(completionSamples) : null,
            renderer: 'custom-webgl',
            gpu,
            browser: navigator.userAgent,
            width: canvas.width,
            height: canvas.height,
            preset: qualityMode ?? preset.name,
            ...(qualityMode ? { qualityMode, finalTier: tier, transitions, renderedTiers } : {}),
            staticPose: preset.staticPose,
            actorIndexing: canvas.dataset.actorIndexing,
            actorVertexBytes: stillBird.byteLength + stillNeighbor.byteLength,
            actorExpandedBytes: (rig.indices.length + resident.indices.length) * 24,
            cpuSkinMs: cpuStats(skinSamples),
            cpuUploadMs: cpuStats(uploadSamples),
            cpuSubmitMs: cpuStats(submitSamples),
            warmupMs: warmup,
            durationMs: duration,
            ...counts,
            timing: frameStats(samples, qualityMode ? 34 : 19),
          });
        }
      } catch {
        engine!.dispose();
        finish({ status: 'interrupted', renderer: 'custom-webgl' });
      }
    }
    requestAnimationFrame(frame);
  } catch {
    finish({ status: 'error', renderer: 'custom-webgl' });
  }
}
