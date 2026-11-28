// 손맛(#25)의 계산 부분: 호봉이 그리기 선택(눈 따라오기·웃음·폴짝·하트)과 도트 포인터 그림.
import { describe, expect, it } from 'vitest';
import { HEART, heartOrigin, poseOf } from '../../src/lib/character/draw.ts';
import { resolveLook } from '../../src/lib/character/look.ts';
import { DEFAULT_LOOK } from '../../src/lib/store/defaults.ts';
import { characterRules as C } from '../../src/lib/character/rules.ts';
import { getSprite } from '../../src/lib/character/sprites.ts';
import { LINES } from '../../src/lib/lines.ts';
import { ARROW, HAND, png } from '../../scripts/cursor-css.mjs';
import { readFileSync } from 'node:fs';

const W = C.canvas.w;

function diff(a: Uint8Array, b: Uint8Array): number[] {
  const out: number[] = [];
  for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) out.push(i);
  return out;
}

describe('호봉이 그리기 선택(#25)', () => {
  const forms = C.forms.map((f) => f.id);

  it('다섯 형태 모두: 눈 따라오기는 눈 둘레만 바꾸고, 웃으면 웃는 눈', () => {
    expect(forms.length).toBeGreaterThanOrEqual(5);
    for (const form of forms) {
      const look = resolveLook(C, form, 5, 'work', DEFAULT_LOOK);
      expect(look.eyes).toBe(C.eyes.default);
      const base = poseOf(look);
      const right = poseOf(look, { gaze: { x: 1, y: 0 } });
      if (!base || !right) throw new Error(form);
      const changed = diff(base.pixels, right.pixels);
      expect(changed.length, form).toBeGreaterThan(0);
      const body = getSprite(look.form.body);
      const [ex, ey] = body?.anchors.eyes ?? [24, 24];
      for (const i of changed) {
        expect(Math.abs((i % W) - ex), form).toBeLessThanOrEqual(10);
        expect(Math.abs(Math.floor(i / W) - ey), form).toBeLessThanOrEqual(6);
      }
      const smile = poseOf(look, { smile: true });
      const happy = poseOf({ ...look, eyes: 'eyes-happy' });
      expect(smile?.pixels, form).toEqual(happy?.pixels);
    }
  });

  it('자는 눈·지친 눈에서는 눈이 따라오지 않고 웃지 않는다', () => {
    for (const mood of ['sleep', 'tired'] as const) {
      const look = resolveLook(C, forms[1] as string, 5, mood, DEFAULT_LOOK);
      const base = poseOf(look);
      expect(poseOf(look, { gaze: { x: -1, y: 1 }, smile: true })?.pixels).toEqual(base?.pixels);
    }
  });

  it('폴짝: 몸은 뜨고 그림자 줄은 그대로', () => {
    const look = resolveLook(C, forms[1] as string, 5, 'work', DEFAULT_LOOK);
    const base = poseOf(look);
    const hop = poseOf(look, { hop: 2 });
    if (!base || !hop) throw new Error('pose');
    const H = base.pixels.length / W;
    // 맨 아래 쪽 그림자 줄(팔레트 f=15)이 같은 자리에 있다
    const shadowRows = (p: Uint8Array) => {
      const rows: number[] = [];
      for (let y = 0; y < H; y += 1)
        for (let x = 0; x < W; x += 1) if (p[y * W + x] === 15) rows.push(y);
      return Math.max(...rows);
    };
    expect(shadowRows(hop.pixels)).toBe(shadowRows(base.pixels));
    expect(diff(base.pixels, hop.pixels).length).toBeGreaterThan(0);
  });

  it('하트는 다섯 형태 모두 캔버스 안·머리 오른쪽 위에서 한 칸씩 오른다', () => {
    for (const form of forms) {
      const look = resolveLook(C, form, 5, 'work', DEFAULT_LOOK);
      const head = getSprite(look.form.body)?.anchors.head ?? [24, 20];
      for (let step = 0; step < 5; step += 1) {
        const o = heartOrigin(head, step);
        expect(o.x, form).toBeGreaterThanOrEqual(head[0]);
        expect(o.x + HEART[0].length, form).toBeLessThanOrEqual(W);
        expect(o.y, form).toBeGreaterThanOrEqual(0);
      }
      const pose = poseOf(look, { heart: 0 });
      const plain = poseOf(look);
      expect(diff(plain?.pixels as Uint8Array, pose?.pixels as Uint8Array).length).toBeGreaterThan(
        0,
      );
    }
  });
});

describe('쓰다듬기 한마디(data/lines.json)', () => {
  it('pet 묶음과 지친 말이 있다', () => {
    expect(LINES.pet.length).toBeGreaterThanOrEqual(5);
    expect(LINES.petTired.length).toBe(1);
    for (const line of [...LINES.pet, ...LINES.petTired]) expect(line).not.toMatch(/\{/);
  });
});

describe('도트 마우스 포인터', () => {
  it('1x 그림은 32px 를 넘지 않는다(Windows 커서 한도)', () => {
    for (const grid of [ARROW, HAND] as string[][]) {
      expect(grid.length * 2).toBeLessThanOrEqual(32);
      expect((grid[0] as string).length * 2).toBeLessThanOrEqual(32);
    }
  });
  it('src/assets/cursor.css 가 스크립트의 그림과 같다', () => {
    const css = readFileSync(new URL('../../src/assets/cursor.css', import.meta.url), 'utf8');
    expect(css).toContain(png(ARROW, 2));
    expect(css).toContain(png(HAND, 4));
  });
});
