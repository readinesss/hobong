<script lang="ts">
  import { theme } from '../app/theme.svelte.ts';
  import {
    DEFAULT_PLACEMENTS,
    type Decoration,
    type LifeData,
    type Room,
  } from '../character/life.ts';

  let {
    room = 'office',
    decorations = [],
    placements = {},
  }: { room?: Room; decorations?: Decoration[]; placements?: LifeData['placements'] } = $props();

  let canvas = $state<HTMLCanvasElement>();

  $effect(() => {
    const ctx = canvas?.getContext('2d');
    const dark = theme.dark || room === 'night';
    const garden = room === 'garden';
    if (!ctx) return;
    const rect = (x: number, y: number, w: number, h: number, color: string) => {
      ctx.fillStyle = color;
      ctx.fillRect(x, y, w, h);
    };
    // 논리 픽셀 160×80. 배경은 밝기 변경 때만 그린다.
    rect(0, 0, 160, 80, dark ? '#374256' : garden ? '#c4d2ae' : '#e5d7bd');
    for (let y = 0; y < 56; y += 16) {
      rect(0, y, 160, 1, dark ? '#30384c' : '#ccb79a');
      for (let x = 0; x < 160; x += 16) {
        rect(x + 3, y + 4, 1, 1, dark ? '#586175' : '#f5e8c9');
      }
    }
    rect(0, 54, 160, 3, '#765d49');
    for (let y = 57; y < 80; y += 8) {
      rect(0, y, 160, 8, dark ? '#66594e' : '#b89b72');
      rect(0, y, 160, 1, '#765d49');
      for (let x = y % 16 === 1 ? 0 : 8; x < 160; x += 16) {
        rect(x, y, 1, 8, '#765d49');
        rect(x + 3, y + 4, 5, 1, dark ? '#9a8c77' : '#c8aa7f');
      }
    }
    // 창문과 계단형 풍경.
    rect(8, 8, 46, 33, '#765d49');
    rect(11, 11, 40, 27, dark ? '#29366f' : '#aec8c1');
    rect(37, 14, 6, 6, dark ? '#f4f4f4' : '#ffcd75');
    for (let x = 11; x < 51; x += 4) {
      const h = 5 + ((x * 3) % 9);
      rect(x, 38 - h, 4, h, dark ? '#47656d' : '#799b9a');
    }
    rect(30, 11, 2, 27, '#765d49');
    rect(11, 24, 40, 2, '#765d49');
    rect(6, 41, 50, 2, '#9b7f60');
    // 책장, 책과 화분.
    rect(121, 10, 30, 42, '#765d49');
    rect(124, 13, 24, 36, dark ? '#30384c' : '#ccb79a');
    for (let y = 27; y <= 43; y += 16) rect(123, y, 26, 2, '#9b7f60');
    for (let i = 0; i < 5; i += 1) {
      const h = 8 + (i % 3);
      const color = i % 3 === 0 ? '#257179' : i % 3 === 1 ? '#ef7d57' : '#94b0c2';
      rect(125 + i * 4, 27 - h, 3, h, color);
    }
    rect(132, 36, 8, 7, '#9b7f60');
    rect(130, 33, 12, 3, '#38b764');
    rect(134, 29, 4, 7, '#38b764');
    if (garden) {
      for (const x of [9, 25, 140]) {
        rect(x, 67, 10, 8, '#765d49');
        rect(x + 4, 59, 2, 10, '#257179');
        rect(x + 1, 61, 5, 3, '#38b764');
        rect(x + 5, 57, 4, 3, '#a7f070');
      }
    }
    if (decorations.includes('plant')) {
      const point = placements.plant ?? DEFAULT_PLACEMENTS.plant;
      const ox = point.x - DEFAULT_PLACEMENTS.plant.x;
      const oy = point.y - DEFAULT_PLACEMENTS.plant.y;
      rect(12 + ox, 65 + oy, 13, 9, '#765d49');
      rect(17 + ox, 55 + oy, 2, 10, '#257179');
      rect(12 + ox, 57 + oy, 6, 3, '#38b764');
      rect(19 + ox, 53 + oy, 6, 4, '#a7f070');
    }
    if (decorations.includes('lamp')) {
      const point = placements.lamp ?? DEFAULT_PLACEMENTS.lamp;
      const ox = point.x - DEFAULT_PLACEMENTS.lamp.x;
      const oy = point.y - DEFAULT_PLACEMENTS.lamp.y;
      rect(110 + ox, 62 + oy, 2, 13, '#765d49');
      rect(106 + ox, 74 + oy, 10, 2, '#765d49');
      rect(105 + ox, 57 + oy, 12, 5, '#ffcd75');
      rect(108 + ox, 54 + oy, 6, 3, '#f4f4f4');
    }
    if (decorations.includes('books')) {
      const point = placements.books ?? DEFAULT_PLACEMENTS.books;
      const ox = point.x - DEFAULT_PLACEMENTS.books.x;
      const oy = point.y - DEFAULT_PLACEMENTS.books.y;
      rect(8 + ox, 45 + oy, 20, 2, '#765d49');
      for (let i = 0; i < 4; i += 1)
        rect(10 + i * 4 + ox, 39 + oy, 3, 6, i % 2 ? '#ef7d57' : '#257179');
    }
    if (decorations.includes('star')) {
      const point = placements.star ?? DEFAULT_PLACEMENTS.star;
      const ox = point.x - DEFAULT_PLACEMENTS.star.x;
      const oy = point.y - DEFAULT_PLACEMENTS.star.y;
      rect(98 + ox, 11 + oy, 3, 9, '#ffcd75');
      rect(95 + ox, 14 + oy, 9, 3, '#ffcd75');
    }
    if (dark) {
      for (const [x, y] of [
        [16, 14],
        [23, 19],
        [44, 18],
      ]) {
        rect(x ?? 0, y ?? 0, 1, 1, '#f4f4f4');
      }
    }
  });
</script>

<canvas bind:this={canvas} width="160" height="80" class="room" aria-hidden="true"></canvas>

<style>
  .room {
    position: absolute;
    top: 0;
    left: 50%;
    z-index: -1;
    width: 480px;
    height: 240px;
    transform: translateX(-50%);
    image-rendering: crisp-edges;
    image-rendering: pixelated;
    pointer-events: none;
  }
</style>
