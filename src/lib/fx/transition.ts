/**
 * 탭 전환(#25): 짧은 도트 디졸브.
 *
 * 화면은 누르는 즉시 바뀌고(기다리게 하지 않는다), 새 화면 위를 덮은 배경색 바둑 도트가
 * 4×4 베이어 순서로 4단계(8/16 → 4/16 → 1/16 → 0) 걷히며 드러난다. 총 120ms.
 * - 도트 한 칸은 6px(--u 두 칸). 배경색(--bg)이라 번쩍이지 않는다.
 * - 덮는 곳은 본문(main)의 화면에 보이는 부분만. 머리줄·탭 막대(모바일 하단 포함)는 그대로 둔다.
 * - 단계마다 미리 만든 무늬(24×24 패턴)로 한 번에 칠한다(칸마다 fillRect 하지 않음).
 * - App.svelte 가 화면(nav.tab)이 바뀔 때 playTransition(main) 을 부른다(누른 탭·숫자 키·다른 화면의 바로가기 모두).
 * - 움직임 줄이기면 하지 않는다.
 */
import { cssColor, env, paint } from './core.ts';

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const LEVELS = [8, 4, 1];
const CELL = 6;
const STEP_MS = 40;

let patterns: (CanvasPattern | null)[] = [];
let patternColor = '';
let patternDpr = 0;

function buildPatterns(ctx: CanvasRenderingContext2D, color: string): void {
  const dpr = window.devicePixelRatio || 1;
  // 화면 배율·모니터가 바뀌어도 도트의 CSS 픽셀 크기를 유지한다.
  if (color === patternColor && dpr === patternDpr && patterns.length) return;
  patternColor = color;
  patternDpr = dpr;
  patterns = LEVELS.map((level) => {
    const tile = document.createElement('canvas');
    // 패턴은 기기 픽셀로 만든다(캔버스가 dpr 배로 그리므로 setTransform 으로 되돌려 칠한다)
    const cell = Math.round(CELL * dpr);
    tile.width = tile.height = cell * 4;
    const t = tile.getContext('2d');
    if (!t) return null;
    t.fillStyle = color;
    BAYER.forEach((v, i) => {
      if (v < level) t.fillRect((i % 4) * cell, Math.floor(i / 4) * cell, cell, cell);
    });
    return ctx.createPattern(tile, 'repeat');
  });
}

let startedAt = Number.NaN;
let rect = { x: 0, y: 0, w: 0, h: 0 };

const painter = (ctx: CanvasRenderingContext2D, now: number): boolean => {
  // 시작 시각은 첫 프레임이 넘긴 시각으로 정한다. rAF 의 시각과 performance.now() 는 브라우저마다
  // 기준이 어긋날 수 있어(WebKit·Firefox) 둘을 섞으면 단계가 틀어져 아무것도 그리지 않았다
  if (Number.isNaN(startedAt)) startedAt = now;
  const step = Math.max(0, Math.floor((now - startedAt) / STEP_MS));
  if (step >= LEVELS.length) return false;
  buildPatterns(ctx, cssColor('--bg', '#dbe3ea'));
  const pattern = patterns[step];
  if (!pattern) return false;
  const dpr = window.devicePixelRatio || 1;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = pattern;
  ctx.fillRect(
    Math.round(rect.x * dpr),
    Math.round(rect.y * dpr),
    Math.round(rect.w * dpr),
    Math.round(rect.h * dpr),
  );
  ctx.restore();
  return true;
};

export function playTransition(target: Element | null = document.querySelector('main')): void {
  if (env.reduced || !target) return;
  const r = target.getBoundingClientRect();
  // 붙어 있는 머리줄(.top) 아래, 하단 탭 막대(모바일 .tabs) 위까지만 덮는다
  const head = document.querySelector('.top')?.getBoundingClientRect();
  const bar = document.querySelector('.tabs')?.getBoundingClientRect();
  const barTop = bar && bar.top > innerHeight / 2 ? bar.top : innerHeight;
  const top = Math.max(0, r.top, head ? head.bottom : 0);
  const bottom = Math.min(innerHeight, r.bottom, barTop);
  if (bottom <= top) return;
  rect = {
    x: Math.max(0, r.left),
    y: top,
    w: Math.min(innerWidth, r.right) - Math.max(0, r.left),
    h: bottom - top,
  };
  startedAt = Number.NaN;
  paint(painter);
}
