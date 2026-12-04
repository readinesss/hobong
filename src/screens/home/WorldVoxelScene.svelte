<script lang="ts">
  import { roomBlocks, ROOM_POINT } from '../../lib/game/world-room.ts';
  import { cameraAngle } from '../../lib/game/world-controls.ts';
  import { env } from '../../lib/fx/core.ts';
  import type { Look } from '../../lib/character/look.ts';
  import { paintPose, poseOf } from '../../lib/character/draw.ts';
  import { PLACES, WORLD_WIDTH, WORLD_HEIGHT, type Point } from '../../lib/game/world.ts';
  import type { Season, WorldLife } from '../../lib/game/world-life.ts';
  import { blockFaces, project, VIEW_H, VIEW_W, worldBlocks } from '../../lib/game/world-voxel.ts';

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
    residentPoint: Point;
    indoors?: boolean;
    onCameraAngle?: (angle: number) => void;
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
    residentPoint,
    onCameraAngle,
    indoors = false,
  }: Props = $props();
  let canvas = $state<HTMLCanvasElement>();
  const blocks = $derived(
    indoors
      ? roomBlocks(living?.decoration ?? 'plain')
      : worldBlocks(season, living, residentPoint),
  );

  let displayed: Point | undefined;
  let height = 0;

  $effect(() => {
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    const target = indoors ? ROOM_POINT : { x: point.x, y: point.y };
    const origin = displayed ?? target;
    const fromHeight = height;
    const toHeight = flying ? 1.7 : 0.1;
    const inRoom = indoors;
    const rotation = inRoom ? 0 : yaw;
    const reportAngle = onCameraAngle;
    const magnification = inRoom ? 2.5 : zoom;
    const scenery = blocks;
    const dark = night;
    const appearance = look;
    const happy = flying || resting;
    const reduce = env.reduced || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const started = performance.now();
    let frame = 0;

    function render(now: number) {
      if (!ctx) return;
      const elapsed = reduce || document.hidden ? 1 : Math.min(1, (now - started) / 190);
      const t = elapsed * elapsed * (3 - 2 * elapsed);
      const p = {
        x: origin.x + (target.x - origin.x) * t,
        y: origin.y + (target.y - origin.y) * t,
      };
      displayed = p;
      height = fromHeight + (toHeight - fromHeight) * t;
      const focus = magnification > 1 ? p : { x: (WORLD_WIDTH - 1) / 2, y: (WORLD_HEIGHT - 1) / 2 };
      const gradient = ctx.createLinearGradient(0, 0, 0, VIEW_H);
      gradient.addColorStop(0, dark ? '#24334d' : '#91c4d2');
      gradient.addColorStop(1, dark ? '#56617c' : '#dcebd4');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      const faces = scenery
        .filter((b) => magnification === 1 || Math.abs(b.x - p.x) + Math.abs(b.y - p.y) < 23)
        .flatMap((block) => blockFaces(block, rotation, magnification, focus))
        .filter((face) => {
          const xs = face.points.map((v) => v.x);
          const ys = face.points.map((v) => v.y);
          return (
            Math.max(...xs) >= 0 &&
            Math.min(...xs) <= VIEW_W &&
            Math.max(...ys) >= 0 &&
            Math.min(...ys) <= VIEW_H
          );
        })
        .sort((a, b) => a.depth - b.depth);
      for (const face of faces) {
        ctx.beginPath();
        for (const [i, v] of face.points.entries()) {
          if (i === 0) ctx.moveTo(v.x, v.y);
          else ctx.lineTo(v.x, v.y);
        }
        ctx.closePath();
        ctx.fillStyle = face.color;
        ctx.fill();
        if (face.shade > 0) {
          ctx.fillStyle = 'rgba(0,0,0,' + face.shade + ')';
          ctx.fill();
        }
      }
      if (dark) {
        ctx.fillStyle = '#17295c55';
        ctx.fillRect(0, 0, VIEW_W, VIEW_H);
      }
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      for (const place of inRoom ? [] : PLACES) {
        const label = project(
          { x: place.x + 0.5, y: place.y + 0.5, z: 1.9 },
          rotation,
          magnification,
          focus,
        );
        if (label.x < 35 || label.x > VIEW_W - 35 || label.y < 16 || label.y > VIEW_H - 16) {
          continue;
        }
        const w = ctx.measureText(place.name).width + 16;
        ctx.fillStyle = dark ? '#26334de8' : '#f6f1dce8';
        ctx.fillRect(label.x - w / 2, label.y - 13, w, 20);
        ctx.fillStyle = dark ? '#ffefcc' : '#45584a';
        ctx.fillText(place.name, label.x, label.y + 1);
      }
      const ground = project(
        { x: p.x + 0.5, y: p.y + 0.5, z: 0.1 },
        rotation,
        magnification,
        focus,
      );
      const actor = project(
        { x: p.x + 0.5, y: p.y + 0.5, z: height },
        rotation,
        magnification,
        focus,
      );
      ctx.fillStyle = '#18262b55';
      ctx.beginPath();
      ctx.ellipse(ground.x, ground.y, 10 * magnification, 4 * magnification, 0, 0, Math.PI * 2);
      ctx.fill();
      const size = magnification > 1 ? 2 : 1;
      const pose = poseOf(appearance, { smile: happy, tick: Math.floor(elapsed * 4) });
      if (pose) {
        paintPose(
          ctx,
          pose,
          Math.round(actor.x - 24 * size),
          Math.round(actor.y - 36 * size),
          size,
        );
      }
      if (elapsed < 1) frame = requestAnimationFrame(render);
    }

    render(started);
    reportAngle?.(cameraAngle(rotation));
    return () => cancelAnimationFrame(frame);
  });
</script>

<canvas bind:this={canvas} width={VIEW_W} height={VIEW_H} data-renderer="canvas" aria-hidden="true"
></canvas>

<style>
  canvas {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    image-rendering: pixelated;
  }
</style>
