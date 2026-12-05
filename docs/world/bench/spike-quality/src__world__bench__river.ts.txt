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
import { frameStats, meshCounts, riverCamera } from './stats.ts';

/** Explicit opt-in benchmark. No personal data, saves, network or active-game state. */
export function runRiverBench(target: HTMLElement, factory = createWorldRenderer, renderer = 'custom-webgl', scale = 1) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(960 * scale);
  canvas.height = Math.round(540 * scale);
  canvas.style.maxWidth = '100%';
  const result = document.createElement('pre');
  result.id = 'world-bench-result';
  target.replaceChildren(canvas, result);
  const finish = (data: object) => {
    result.textContent = JSON.stringify(data);
  };
  try {
    const engine = factory(canvas);
    if (!engine) {
      finish({ status: 'unsupported', renderer });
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
    const context = canvas.getContext('webgl2');
    const gpu = context ? String(context.getParameter(context.RENDERER)) : null;
    let visual: { pixels: string; opaque: number } | null = null;
    const samples: number[] = [];
    const cpuSamples: number[] = [];
    const skinSamples: number[] = [];
    const submitSamples: number[] = [];
    let start: number | null = null;
    let last: number | null = null;
    let counts = meshCounts([]);
    const warmup = 1000;
    const duration = 10000;

    function frame(now: number) {
      try {
        if (document.hidden || context?.isContextLost()) throw new Error('benchmark interrupted');
        start ??= now;
        const elapsed = now - start;
        const phase = Math.max(0, Math.min(1, (elapsed - warmup) / duration));
        if (elapsed >= warmup && last !== null) samples.push(now - last);
        last = now;
        const cpuStart = performance.now();
        const bird = skinBird(rig, { clip: 'idle', time: phase * 10 });
        const neighbor = skinBird(resident, { clip: 'idle', time: phase * 10 });
        const skinEnd = performance.now();
        engine!.companion(bird);
        engine!.resident(neighbor);
        engine!.draw(riverCamera(phase), actor, false, phase * 10, npc);
        const submitEnd = performance.now();
        if (elapsed >= warmup) {
          skinSamples.push(Math.max(0.001, skinEnd - cpuStart));
          submitSamples.push(Math.max(0.001, submitEnd - skinEnd));
          cpuSamples.push(Math.max(0.001, submitEnd - cpuStart));
        }
        counts = meshCounts([terrain.length, nature.length, bird.length, neighbor.length]);
        if (!visual && context) {
          const rgba = new Uint8Array(canvas.width * canvas.height * 4);
          context.readPixels(0, 0, canvas.width, canvas.height, context.RGBA, context.UNSIGNED_BYTE, rgba);
          let pixels = '';
          let opaque = 0;
          for (let y = 0; y < 18; y += 1) {
            for (let x = 0; x < 32; x += 1) {
              const i = 4 * (Math.floor((y + 0.5) * canvas.height / 18) * canvas.width + Math.floor((x + 0.5) * canvas.width / 32));
              pixels += String.fromCharCode(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!, rgba[i + 3]!);
              if (rgba[i + 3]! > 0) opaque += 1;
            }
          }
          visual = { pixels: btoa(pixels), opaque };
        }
        if (elapsed < warmup + duration) requestAnimationFrame(frame);
        else {
          engine!.dispose();
          finish({
            status: 'ok',
            scene: 'river-v1',
            renderer,
            gpu,
            glVersion: context?.getParameter(context.VERSION),
            antialias: context?.getContextAttributes()?.antialias,
            visual,
            browser: navigator.userAgent,
            width: canvas.width,
            height: canvas.height,
            preset: renderer,
            warmupMs: warmup,
            durationMs: duration,
            ...counts,
            timing: frameStats(samples),
            cpuSkin: frameStats(skinSamples),
            cpuSubmit: frameStats(submitSamples),
            cpuTotal: frameStats(cpuSamples),
          });
        }
      } catch (error) {
        engine!.dispose();
        finish({ status: 'interrupted', renderer, error: String(error) });
      }
    }
    requestAnimationFrame(frame);
  } catch (error) {
    finish({ status: 'error', renderer, error: String(error) });
  }
}
