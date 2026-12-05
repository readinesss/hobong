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
export function runRiverBench(target: HTMLElement) {
  const canvas = document.createElement('canvas');
  canvas.width = 960;
  canvas.height = 540;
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
        const bird = skinBird(rig, { clip: 'idle', time: phase * 10 });
        const neighbor = skinBird(resident, { clip: 'idle', time: phase * 10 });
        engine!.companion(bird);
        engine!.resident(neighbor);
        engine!.draw(riverCamera(phase), actor, false, phase * 10, npc);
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
            preset: 'fixed-baseline',
            warmupMs: warmup,
            durationMs: duration,
            ...counts,
            timing: frameStats(samples),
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
