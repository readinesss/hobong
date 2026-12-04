<script lang="ts">
  import type { Look } from '../../lib/character/look.ts';
  import { paintPose, poseOf } from '../../lib/character/draw.ts';
  import type { Point } from '../../lib/game/world.ts';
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
  }

  let { look, point, season, living, night, flying, resting, yaw, zoom }: Props = $props();
  let canvas = $state<HTMLCanvasElement>();
  const blocks = $derived(worldBlocks(season, living));

  $effect(() => {
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    const focus = zoom > 1 ? point : { x: 5.5, y: 3.5 };
    const faces = blocks
      .flatMap((block) => blockFaces(block, yaw, zoom, focus))
      .sort((a, b) => a.depth - b.depth);
    ctx.fillStyle = night ? '#29374d' : '#c5dcd8';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    const ground = project({ x: point.x + 0.5, y: point.y + 0.5, z: 0.1 }, yaw, zoom, focus);
    const actor = project(
      { x: point.x + 0.5, y: point.y + 0.5, z: flying ? 1.7 : 0.1 },
      yaw,
      zoom,
      focus,
    );
    let drawn = false;
    function drawActor() {
      if (!ctx || drawn) return;
      drawn = true;
      ctx.fillStyle = '#18262b55';
      ctx.beginPath();
      ctx.ellipse(ground.x, ground.y, 9 * zoom, 4 * zoom, 0, 0, Math.PI * 2);
      ctx.fill();
      const size = Math.max(1, Math.round(zoom));
      const pose = poseOf(look, { smile: flying || resting });
      paintPose(ctx, pose, Math.round(actor.x - 24 * size), Math.round(actor.y - 36 * size), size);
    }
    for (const face of faces) {
      if (face.depth > actor.z + 0.1) drawActor();
      ctx.beginPath();
      for (const [i, p] of face.points.entries()) {
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.closePath();
      ctx.fillStyle = face.color;
      ctx.fill();
      if (face.shade > 0) {
        ctx.fillStyle = 'rgba(0,0,0,' + face.shade + ')';
        ctx.fill();
      }
    }
    drawActor();
    if (night) {
      ctx.fillStyle = '#1b2c6638';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  });
</script>

<canvas bind:this={canvas} width={VIEW_W} height={VIEW_H} aria-hidden="true"></canvas>

<style>
  canvas {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
    image-rendering: pixelated;
  }
</style>
