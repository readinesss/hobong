import { characterRules as C } from '../../lib/character/rules.ts';
import { resolveLook } from '../../lib/character/look.ts';
import { cabinMesh, combineMeshes } from '../../lib/game/world-architecture.ts';
import { createBirdRig, skinBird } from '../../lib/game/world-bird-rig.ts';
import { landscapeBlocks, landscapeMesh } from '../../lib/game/world-landscape.ts';
import { emptyWorldLife } from '../../lib/game/world-life.ts';
import { meshBlocks } from '../../lib/game/world-mesh.ts';
import { natureMesh } from '../../lib/game/world-nature.ts';
import { worldBlocks } from '../../lib/game/world-voxel.ts';
import { createWorldRenderer } from '../../lib/game/world-webgl.ts';
import { benchPreset, cpuStats, frameStats, meshCounts, riverCamera } from './stats.ts';
import { createAdaptiveQuality, renderSize, type QualityTier } from '../render/quality.ts';

/** Explicit opt-in benchmark. No personal data, saves, network or active-game state. */
export function runRiverBench(target: HTMLElement) {
  const canvas = document.createElement('canvas');
  const preset = benchPreset(location.search);
  const requested = new URLSearchParams(location.search).get('quality');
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
    const terrain = combineMeshes(
      meshBlocks([
        ...landscapeBlocks('spring', true),
        ...worldBlocks('spring', emptyWorldLife(), undefined, true),
      ]),
      landscapeMesh('spring'),
      cabinMesh('spring'),
    );
    const nature = natureMesh('spring');
    const rig = createBirdRig(resolveLook(C, 'bird', 1, 'work'), C.palette);
    const resident = createBirdRig(resolveLook(C, 'fledgling', 1, 'work'), C.palette);
    engine.terrain(terrain);
    engine.nature(nature);
    const actor = { x: 7.5, y: 3.5, z: 0.02, heading: 0 };
    const npc = { x: 5.5, y: 2.5, z: 0.02, heading: 0 };
    const context = canvas.getContext('webgl');
    const gpu = context ? String(context.getParameter(context.RENDERER)) : null;
    const samples: number[] = [];
    const skinSamples: number[] = [];
    const uploadSamples: number[] = [];
    const submitSamples: number[] = [];
    const stillBird = skinBird(rig, { clip: 'idle', time: 0 });
    const stillNeighbor = skinBird(resident, { clip: 'idle', time: 0 });
    if (preset.staticPose) {
      engine.companion(stillBird);
      engine.resident(stillNeighbor);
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
          : skinBird(rig, { clip: 'idle', time: phase * 10 });
        const neighbor = preset.staticPose
          ? stillNeighbor
          : skinBird(resident, { clip: 'idle', time: phase * 10 });
        const uploadStart = performance.now();
        if (!preset.staticPose) {
          engine!.companion(bird);
          engine!.resident(neighbor);
        }
        const submitStart = performance.now();
        engine!.draw(
          riverCamera(phase),
          actor,
          false,
          phase * 10,
          npc,
          tier === 'high' ? 2 : tier === 'low' ? 0 : 1,
        );
        previousCpu = [
          uploadStart - skinStart,
          submitStart - uploadStart,
          performance.now() - submitStart,
        ];
        counts = meshCounts([terrain.length, nature.length, bird.length, neighbor.length]);
        if (elapsed < warmup + duration) requestAnimationFrame(frame);
        else {
          engine!.dispose();
          finish({
            status: 'ok',
            scene: 'river-v1',
            renderer: 'custom-webgl',
            gpu,
            browser: navigator.userAgent,
            width: canvas.width,
            height: canvas.height,
            preset: qualityMode ?? preset.name,
            ...(qualityMode ? { qualityMode, finalTier: tier, transitions, renderedTiers } : {}),
            staticPose: preset.staticPose,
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
