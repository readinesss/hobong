/**
 * '호봉이 결재 받기'(#55) 그리기(브라우저 전용). 규칙은 catch.ts, 여기서는 판을 그림 픽셀로 옮기기만 한다.
 *
 * - 놀이판(144×176)을 같은 크기의 숨은 캔버스에 그린 뒤, 보이는 캔버스에 정수배로 키워 옮긴다(보간 끔 → 픽셀이 또렷).
 * - 물건 그림은 앱 아이콘(결재 서류·도장·승급 별·하트)을 그대로 쓰고, 야근 구름만 여기서 그린다.
 *   호봉이는 홈과 같은 합성(poseOf)이라 꾸민 모습 그대로 나온다.
 * - 움직임 줄이기: 화면 흔들림·튀는 조각·떠오르는 점수·깜빡임이 없다(점수 글자는 제자리에서 잠깐 보였다 사라진다).
 */
import { compose, toRgba } from '../character/compose.ts';
import { poseOf } from '../character/draw.ts';
import type { Look } from '../character/look.ts';
import { characterRules } from '../character/rules.ts';
import { getSprite } from '../character/sprites.ts';
import {
  FIELD_H,
  FIELD_W,
  FLOOR_Y,
  CATCH_Y,
  CATCH_HALF_W,
  CATCH_BOTTOM,
  HURT_MS,
  ITEM_SIZE,
  type GameEvent,
  type GameState,
  type ItemKind,
} from './catch.ts';

const PAL = characterRules.palette;
const col = (i: number) => PAL[i] ?? '#000';

/** 야근 구름(20×13, 찌푸린 얼굴). 글자는 팔레트 인덱스(16진), '.' 는 빈칸 */
export const CLOUD = [
  '......000...000.....',
  '....00eee0.0eee0....',
  '..000eeeee0eeeeee0..',
  '.0eeeeeeeeeeeeeeee0.',
  '0eefffffffffffffffe0',
  '0ffff00ffffff00ffff0',
  '0fffff0cffffc0fffff0',
  '0fffffccffffccfffff0',
  '0ffffffff00ffffffff0',
  '0fffffff0ff0fffffff0',
  '.0ffffffffffffffff0.',
  '..00ff00fff00ff000..',
  '....00..000..00.....',
] as const;

/** 3×5 숫자 글꼴(점수 팝업). 1 = 칠함 */
const DIGITS: Readonly<Record<string, string>> = {
  '0': '111101101101111',
  '1': '010110010010111',
  '2': '111001111100111',
  '3': '111001111001111',
  '4': '101101111001001',
  '5': '111100111001111',
  '6': '111100111101111',
  '7': '111001010010010',
  '8': '111101111101111',
  '9': '111101111001111',
  '+': '000010111010000',
  x: '000101010101000',
};

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function fromRows(rows: readonly string[]): HTMLCanvasElement {
  const h = rows.length;
  const w = rows[0]?.length ?? 0;
  const c = makeCanvas(w, h);
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  rows.forEach((row, y) =>
    [...row].forEach((ch, x) => {
      if (ch === '.') return;
      ctx.fillStyle = col(parseInt(ch, 16));
      ctx.fillRect(x, y, 1, 1);
    }),
  );
  return c;
}

function fromSprite(name: string): HTMLCanvasElement | null {
  const sprite = getSprite(name);
  if (!sprite) return null;
  const comp = compose([{ sprite }], { w: sprite.w, h: sprite.h, body: sprite });
  const c = makeCanvas(comp.w, comp.h);
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const rgba = toRgba(comp, PAL);
  ctx.putImageData(
    new ImageData(rgba as unknown as Uint8ClampedArray<ArrayBuffer>, comp.w, comp.h),
    0,
    0,
  );
  return c;
}

const ICONS: Readonly<Record<Exclude<ItemKind, 'cloud'>, string>> = {
  paper: 'icon-document',
  stamp: 'icon-stamp',
  star: 'icon-star',
};

const art = new Map<string, HTMLCanvasElement | null>();
function itemArt(kind: ItemKind): HTMLCanvasElement | null {
  let c = art.get(kind);
  if (c === undefined) {
    c = kind === 'cloud' ? fromRows(CLOUD) : fromSprite(ICONS[kind]);
    art.set(kind, c);
  }
  return c;
}

/** 호봉이 그림(모습·박자가 같으면 다시 만들지 않는다) */
let hobong: { key: string; canvas: HTMLCanvasElement } | null = null;
let lastLook: Look | null = null;
function hobongArt(look: Look, tick: number, hop: number, smile: boolean, dark: boolean) {
  const key = `${tick}|${hop}|${smile ? 1 : 0}|${dark ? 1 : 0}`;
  if (hobong && hobong.key === key && lastLook === look) return hobong.canvas;
  const comp = poseOf(look, { tick, hop, smile, shadowInk: dark ? 0 : undefined });
  const c = hobong?.canvas ?? makeCanvas(48, 48);
  const ctx = c.getContext('2d');
  if (comp && ctx) {
    ctx.clearRect(0, 0, 48, 48);
    ctx.putImageData(
      new ImageData(toRgba(comp, PAL) as unknown as Uint8ClampedArray<ArrayBuffer>, comp.w, comp.h),
      0,
      0,
    );
  }
  hobong = { key, canvas: c };
  lastLook = look;
  return c;
}

/** 배경(하늘·먼 건물·바닥). 밝기마다 한 장 */
const backs = new Map<boolean, HTMLCanvasElement>();
function background(dark: boolean): HTMLCanvasElement {
  const cached = backs.get(dark);
  if (cached) return cached;
  const c = makeCanvas(FIELD_W, FIELD_H);
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  // 하늘: 위에서 아래로 띠 세 줄(도트 그러데이션)
  const sky = dark ? [8, 8, 9] : [11, 11, 10];
  const bands = [0, 70, 118, FLOOR_Y];
  sky.forEach((ci, i) => {
    ctx.fillStyle = col(ci);
    ctx.fillRect(0, bands[i] ?? 0, FIELD_W, (bands[i + 1] ?? FLOOR_Y) - (bands[i] ?? 0));
  });
  // 띠 사이 체크 무늬(두 색을 한 칸씩 섞는다)
  for (let i = 1; i < sky.length; i += 1) {
    const y = bands[i] ?? 0;
    ctx.fillStyle = col(sky[i - 1] ?? 0);
    for (let x = 0; x < FIELD_W; x += 2) {
      ctx.fillRect(x, y, 1, 1);
      ctx.fillRect(x + 1, y + 2, 1, 1);
    }
  }
  // 먼 청사·건물 실루엣(창문은 밤에만 불이 켜진다)
  const buildings = [
    [0, 26, 34],
    [24, 18, 22],
    [40, 30, 44],
    [68, 22, 28],
    [88, 34, 38],
    [118, 26, 30],
  ] as const;
  for (const [x, w, h] of buildings) {
    ctx.fillStyle = col(dark ? 15 : 13);
    ctx.fillRect(x, FLOOR_Y - h, w, h);
    ctx.fillStyle = col(dark ? 4 : 12);
    for (let wy = FLOOR_Y - h + 4; wy < FLOOR_Y - 6; wy += 6)
      for (let wx = x + 3; wx < x + w - 3; wx += 5)
        if (!dark || (wx * 7 + wy * 3) % 5 < 2) ctx.fillRect(wx, wy, 2, 3);
  }
  // 바닥: 사무실 타일
  ctx.fillStyle = col(dark ? 14 : 13);
  ctx.fillRect(0, FLOOR_Y, FIELD_W, FIELD_H - FLOOR_Y);
  ctx.fillStyle = col(0);
  ctx.fillRect(0, FLOOR_Y, FIELD_W, 1);
  ctx.fillStyle = col(dark ? 15 : 14);
  for (let x = 0; x < FIELD_W; x += 12) ctx.fillRect(x, FLOOR_Y + 1, 1, FIELD_H - FLOOR_Y - 1);
  ctx.fillRect(0, FLOOR_Y + 8, FIELD_W, 1);
  backs.set(dark, c);
  return c;
}

/** 덧그림(조각·점수 팝업·흔들림). 판 밖에서 보이는 시간으로 흐른다 */
export interface Pop {
  x: number;
  y: number;
  text: string;
  color: number;
  age: number;
}
export interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: number;
  age: number;
}
export interface Fx {
  pops: Pop[];
  sparks: Spark[];
  /** 남은 흔들림·붉은 테·쾅 표시 시간(ms) */
  shake: number;
  flash: number;
  blast: number;
  seed: number;
}

export function newFx(): Fx {
  return { pops: [], sparks: [], shake: 0, flash: 0, blast: 0, seed: 7 };
}

const POP_MS = 650;
const SPARK_MS = 420;
const KIND_COLOR: Readonly<Record<ItemKind, number>> = { paper: 12, stamp: 2, star: 4, cloud: 14 };

function fxRand(fx: Fx): number {
  fx.seed = (Math.imul(fx.seed, 1103515245) + 12345) >>> 0;
  return (fx.seed >>> 8) / 16777216;
}

/** 판의 일 → 덧그림 */
export function fxFromEvents(fx: Fx, events: readonly GameEvent[], reduced: boolean): void {
  for (const e of events) {
    if (e.type === 'catch') {
      fx.pops.push({
        x: e.x,
        y: e.y - 6,
        text: `+${e.points}`,
        color: e.kind === 'star' ? 4 : 12,
        age: 0,
      });
      if (!reduced)
        for (let i = 0; i < (e.kind === 'star' ? 10 : 6); i += 1) {
          const a = fxRand(fx) * Math.PI * 2;
          const v = 30 + fxRand(fx) * 40;
          fx.sparks.push({
            x: e.x,
            y: e.y,
            vx: Math.cos(a) * v,
            vy: Math.sin(a) * v - 30,
            color: KIND_COLOR[e.kind],
            age: 0,
          });
        }
    } else if (e.type === 'mult') {
      fx.pops.push({ x: FIELD_W / 2, y: 40, text: `x${e.mult}`, color: 3, age: 0 });
    } else if (e.type === 'hit') {
      fx.flash = 320;
      if (!reduced) fx.shake = 260;
    } else if (e.type === 'blast') {
      fx.blast = 450;
      if (e.points > 0)
        fx.pops.push({ x: FIELD_W / 2, y: 70, text: `+${e.points}`, color: 2, age: 0 });
    }
  }
}

/** 덧그림 시간을 흘린다. 남은 것이 있으면 true */
export function stepFx(fx: Fx, ms: number): boolean {
  const dt = ms / 1000;
  fx.pops = fx.pops.filter((p) => (p.age += ms) < POP_MS);
  fx.sparks = fx.sparks.filter((s) => {
    s.age += ms;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 160 * dt;
    return s.age < SPARK_MS;
  });
  fx.shake = Math.max(0, fx.shake - ms);
  fx.flash = Math.max(0, fx.flash - ms);
  fx.blast = Math.max(0, fx.blast - ms);
  return fx.pops.length > 0 || fx.sparks.length > 0 || fx.shake + fx.flash + fx.blast > 0;
}

function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  y: number,
  color: number,
) {
  const w = text.length * 4 - 1;
  const x0 = Math.round(cx - w / 2);
  const y0 = Math.round(y);
  const paint = (dx: number, dy: number, c: number) => {
    ctx.fillStyle = col(c);
    [...text].forEach((ch, i) => {
      const glyph = DIGITS[ch];
      if (!glyph) return;
      for (let k = 0; k < 15; k += 1)
        if (glyph[k] === '1')
          ctx.fillRect(x0 + i * 4 + (k % 3) + dx, y0 + Math.floor(k / 3) + dy, 1, 1);
    });
  };
  for (const [dx, dy] of [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1],
  ] as const)
    paint(dx, dy, 0);
  paint(0, 0, color);
}

export interface Scene {
  /** 놀이 중·끝난 판. 아직 시작하지 않았으면 null(호봉이만 가운데 서 있다) */
  state: GameState | null;
  look: Look;
  dark: boolean;
  reduced: boolean;
  /** 화면 시간(ms). 호봉이 숨쉬기·걷기 박자 */
  now: number;
  fx: Fx;
}

/** 판 한 장을 그림 픽셀 캔버스에 그린다 */
export function drawScene(ctx: CanvasRenderingContext2D, scene: Scene): void {
  const { state, fx, reduced } = scene;
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, FIELD_W, FIELD_H);
  const shake = !reduced && fx.shake > 0 ? (Math.floor(fx.shake / 40) % 2 === 0 ? 2 : -2) : 0;
  ctx.setTransform(1, 0, 0, 1, shake, 0);
  ctx.drawImage(background(scene.dark), 0, 0);

  // 호봉이
  const x = state ? state.x : FIELD_W / 2;
  const walking = !!state && state.moving && state.phase === 'play';
  const beat = reduced ? 0 : Math.floor(scene.now / 250);
  const hop = walking && !reduced ? Math.floor(scene.now / 120) % 2 : 0;
  const smile = !!state && state.combo >= 5;
  const hurtBlink =
    !!state && state.hurt > 0 && !reduced && Math.floor((HURT_MS - state.hurt) / 200) % 2 === 1;
  const sprite = hobongArt(scene.look, beat, hop, smile, scene.dark);
  if (!hurtBlink) {
    if (state && state.hurt > 0 && reduced) ctx.globalAlpha = 0.55;
    ctx.drawImage(sprite, Math.round(x - 24), FLOOR_Y - 44);
    ctx.globalAlpha = 1;
  }

  // Visible receiving zone: matches the collision rectangle.
  if (state?.phase === 'play') {
    ctx.strokeStyle = col(scene.dark ? 4 : 0);
    ctx.setLineDash([3, 3]);
    ctx.strokeRect(
      Math.round(x - CATCH_HALF_W) + 0.5,
      CATCH_Y + 0.5,
      CATCH_HALF_W * 2,
      CATCH_BOTTOM - CATCH_Y,
    );
    ctx.setLineDash([]);
  }
  // 물건
  if (state)
    for (const item of state.items) {
      const a = itemArt(item.kind);
      if (!a) continue;
      ctx.drawImage(
        a,
        Math.round(item.x - a.width / 2),
        Math.round(item.y - (item.kind === 'cloud' ? a.height / 2 : ITEM_SIZE / 2)),
      );
    }

  // 조각·점수
  for (const s of fx.sparks) {
    ctx.fillStyle = col(s.color);
    ctx.fillRect(Math.round(s.x), Math.round(s.y), 2, 2);
  }
  for (const p of fx.pops) {
    const rise = reduced ? 0 : (p.age / POP_MS) * 12;
    drawText(ctx, p.text, p.x, p.y - rise, p.color);
  }

  // 도장 쾅: 가운데 큰 도장 자국
  if (fx.blast > 0) {
    const stamp = itemArt('stamp');
    const s = reduced ? 3 : fx.blast > 300 ? 4 : 3;
    if (stamp)
      ctx.drawImage(
        stamp,
        Math.round(FIELD_W / 2 - (stamp.width * s) / 2),
        Math.round(70 - (stamp.height * s) / 2),
        stamp.width * s,
        stamp.height * s,
      );
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // 부딪힘: 붉은 테(움직임 줄이기에서도 색으로 알린다)
  if (fx.flash > 0) {
    ctx.fillStyle = col(2);
    ctx.fillRect(0, 0, FIELD_W, 2);
    ctx.fillRect(0, FIELD_H - 2, FIELD_W, 2);
    ctx.fillRect(0, 0, 2, FIELD_H);
    ctx.fillRect(FIELD_W - 2, 0, 2, FIELD_H);
  }
}

/** 숨은 판 캔버스를 보이는 캔버스에 정수배로 옮긴다 */
export function present(target: HTMLCanvasElement, source: HTMLCanvasElement): void {
  const ctx = target.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(source, 0, 0, source.width, source.height, 0, 0, target.width, target.height);
}

export function makeField(): HTMLCanvasElement {
  return makeCanvas(FIELD_W, FIELD_H);
}
