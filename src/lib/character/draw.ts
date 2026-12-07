import { seniorMedalSprite } from './senior-medal.ts';
/**
 * 캐릭터를 캔버스에 그린다(브라우저 전용).
 * 합성은 compose()가 하고, 여기서는 48×48 결과를 정수 배율로만 확대해 옮긴다.
 */
import { compose, toRgba, type Layer } from './compose.ts';
import type { Look } from './look.ts';
import { recolorBody, skinSprite } from './regions.ts';
import { characterRules } from './rules.ts';
import { getSprite } from './sprites.ts';
import { fittedSpriteName } from './sprite-format.ts';

export interface PoseOptions {
  /** 애니메이션 박자(0부터 계속 증가). 정지 화면은 0 */
  tick?: number;
  /** 눈을 강제로 바꾼다(부화·진화 연출용) */
  eyes?: string;
  /** 몸 전체를 한 색(팔레트 인덱스)으로 칠한 실루엣 */
  silhouette?: number;
  /** 그림자·효과를 빼고 몸통과 소품만 */
  plain?: boolean;
  /** 효과(움직이는 부품: 반짝이·동전 등)만 빼고 그림자는 둔다. 돌려 보기(#22)의 2D 장면이 입체와 같은 것만 그리게 */
  still?: boolean;
  /** 그림자를 이 색(팔레트 인덱스)으로 칠한다. 어두운 바닥에서 그림자가 묻히지 않게(야근 모드) */
  shadowInk?: number;
  /**
   * 눈이 바라보는 쪽(#25 눈 따라오기). 눈 부품만 스프라이트 1px 민다. 기본 눈(eyes-open)일 때만 —
   * 자는 눈·지친 눈·웃는 눈은 그대로다.
   */
  gaze?: { x: number; y: number };
  /** 웃는 눈(#25: 마우스를 올리거나 쓰다듬을 때). 기본 눈일 때만 eyes-happy 로 바꾼다 */
  smile?: boolean;
  /** 폴짝 뜬 높이(스프라이트 px, #25 쓰다듬기). 몸만 뜨고 그림자는 땅에 남는다 */
  hop?: number;
  /** 하트가 떠오른 칸(0~4, #25 쓰다듬기). 머리 오른쪽 위 효과 자리에서 한 칸씩 오른다 */
  heart?: number | null;
}

/** 쓰다듬기 하트(5×5). 글자는 팔레트 인덱스(16진), '.' 는 빈칸: 빨강(2) + 흰 반짝(c) */
export const HEART = ['.2.2.', '2c222', '22222', '.222.', '..2..'] as const;
/** 하트가 머리 앵커에서 떨어진 자리(스프라이트 px). 머리 오른쪽 위 효과 자리(x33~46, 위 14행) 안에 든다 */
export const HEART_OFFSET = { x: 9, y: -4 } as const;
/** 하트를 그릴 머리 위치. 다섯 형태의 머리 앵커 높이가 달라(18~22) 하트가 효과 자리를 벗어나지 않게 위를 묶는다 */
export function heartOrigin(
  head: readonly [number, number],
  step: number,
): { x: number; y: number } {
  const x = Math.max(0, Math.min(W - 5, head[0] + HEART_OFFSET.x));
  const y = Math.max(0, head[1] + HEART_OFFSET.y - step);
  return { x, y };
}

const { w: W, h: H } = characterRules.canvas;
/** 그림자 스프라이트의 색(팔레트 f) */
const SHADOW_COLOR = 15;

/** 48×48 팔레트 인덱스 그림을 만든다 */
export function poseOf(look: Look, options: PoseOptions = {}) {
  const tick = options.tick ?? 0;
  const base = getSprite(look.form.body);
  if (!base) return null;
  // 꾸미기 색을 영역별로 칠한 몸통(기본 모습이면 원본 그대로). 앵커는 원본과 같다
  const body = recolorBody(base, look.paint);
  // 박자: 4틱(약 1초)마다 한 번 숨쉬듯 1px 내려앉고, 20틱마다 한 번 깜빡인다.
  const bob = tick % 4 >= 2 ? 1 : 0;
  const plainEyes = options.eyes === undefined && look.eyes === characterRules.eyes.default;
  const happy = !!options.smile && plainEyes;
  const blink = look.canBlink && !happy && tick % 20 === 19;
  const fxFrame = Math.floor(tick / 2);
  const hop = Math.max(0, Math.round(options.hop ?? 0));

  const layers: Layer[] = [{ sprite: body }];
  const eyesName =
    options.eyes ?? (happy ? 'eyes-happy' : blink ? characterRules.eyes.blink : look.eyes);
  const eyes = getSprite(eyesName);
  // 눈 따라오기: 뜬 눈(기본 눈, 깜빡이지 않을 때)만 1칸 민다
  const gazeOn = plainEyes && eyesName === characterRules.eyes.default && options.gaze;
  const clamp = (v: number) => Math.max(-1, Math.min(1, Math.round(v)));
  if (eyes)
    layers.push(
      gazeOn
        ? { sprite: eyes, dx: clamp(options.gaze?.x ?? 0), dy: clamp(options.gaze?.y ?? 0) }
        : { sprite: eyes },
    );
  const shadow = look.form.shadow ?? characterRules.shadow;
  for (const part of look.parts) {
    const raw = getSprite(fittedSpriteName(look.form.id, part.sprite));
    if (!raw) continue;
    // @skin 손 소품: 쥔 날개 끝이 몸 색을 따른다
    const sprite = skinSprite(raw, look.paint.body);
    const isShadow = part.sprite === shadow;
    if (options.plain && (part.animated || isShadow)) continue;
    if (options.still && part.animated) continue;
    const remap =
      isShadow && options.shadowInk !== undefined
        ? { ...part.remap, [SHADOW_COLOR]: options.shadowInk }
        : part.remap;
    layers.push({
      sprite,
      remap,
      frame: part.animated ? fxFrame : 0,
      halo: part.halo,
      // 폴짝: 그림자는 땅에 남긴다(몸이 뜬 만큼 되돌린다)
      ...(isShadow && hop ? { dy: hop } : {}),
    });
  }
  const medal = seniorMedalSprite(look.seniorMedal);
  if (medal) layers.push({ sprite: medal });
  const comp = compose(layers, { w: W, h: H, body, bodyDy: bob - hop });
  if (options.heart !== null && options.heart !== undefined && options.silhouette === undefined) {
    const head = body.anchors.head ?? [24, 20];
    const { x: x0, y: y0 } = heartOrigin(head, options.heart);
    HEART.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        if (ch === '.') return;
        const tx = x0 + x;
        const ty = y0 + y;
        if (tx >= 0 && tx < W && ty >= 0 && ty < H) comp.pixels[ty * W + tx] = parseInt(ch, 16);
      }),
    );
  }
  if (options.silhouette !== undefined) {
    for (let i = 0; i < comp.pixels.length; i += 1) {
      if (comp.pixels[i] !== 255) comp.pixels[i] = options.silhouette;
    }
  }
  return comp;
}

/** 스프라이트 하나(알 등)를 프레임 지정으로 그린다 */
export function poseOfSprite(name: string, frame = 0) {
  const sprite = getSprite(name);
  if (!sprite) return null;
  return compose([{ sprite, frame }], { w: W, h: H, body: sprite });
}

let scratch: HTMLCanvasElement | null = null;

/**
 * 합성 결과를 대상 캔버스에 scale배(정수)로 그린다. 보간을 꺼서 픽셀이 흐려지지 않는다.
 * dx, dy는 대상 캔버스의 픽셀 좌표.
 */
export function paintPose(
  ctx: CanvasRenderingContext2D,
  comp: { w: number; h: number; pixels: Uint8Array },
  dx: number,
  dy: number,
  scale: number,
): void {
  scratch ??= document.createElement('canvas');
  if (scratch.width !== comp.w || scratch.height !== comp.h) {
    scratch.width = comp.w;
    scratch.height = comp.h;
  }
  const sctx = scratch.getContext('2d');
  if (!sctx) return;
  const rgba = toRgba(comp, characterRules.palette);
  sctx.putImageData(
    new ImageData(rgba as unknown as Uint8ClampedArray<ArrayBuffer>, comp.w, comp.h),
    0,
    0,
  );
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(scratch, 0, 0, comp.w, comp.h, dx, dy, comp.w * scale, comp.h * scale);
}

export const SPRITE_SIZE = W;
