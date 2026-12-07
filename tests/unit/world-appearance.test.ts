import { describe, expect, it } from 'vitest';
import { poseOf } from '../../src/lib/character/draw.ts';
import { rigProps } from '../../src/lib/game/world-rig-props.ts';
import { createBirdRig } from '../../src/lib/game/world-bird-rig.ts';
import { resolveLook, type PropOwner } from '../../src/lib/character/look.ts';
import { characterRules as C } from '../../src/lib/character/rules.ts';
import { DEFAULT_LOOK } from '../../src/lib/store/defaults.ts';
import type { CharacterLook } from '../../src/lib/store/schema.ts';
import { KEYS, clearAll, memoryStore } from '../../src/lib/store/storage.ts';
import {
  APPEARANCE_KEY,
  APPEARANCE_MAX_BYTES,
  appearanceCatalog,
  appearanceLook,
  appearanceOf,
  appearanceOrDefault,
  characterLookOf,
  defaultAppearance,
  parseAppearance,
  serializeAppearance,
  type AppearanceDto,
} from '../../src/world/appearance/contract.ts';

/** 외형 계약 v1(W0-05, WD-003): 열거값만, 엄격한 검증, 같은 모습, 인사 정보 0건 */
const catalog = appearanceCatalog(C);
const look = (patch: Partial<CharacterLook> = {}): CharacterLook => ({
  ...DEFAULT_LOOK,
  deco: { ...DEFAULT_LOOK.deco },
  ...patch,
});

/** 칸마다 값을 하나씩 바꾼 모습 + 고정 시드의 섞인 모습 */
function samples(): { form: string; look: CharacterLook }[] {
  const out: { form: string; look: CharacterLook }[] = [];
  for (const form of catalog.form) out.push({ form, look: look() });
  for (const body of catalog.body) out.push({ form: 'bird', look: look({ body }) });
  for (const crest of catalog.crest) out.push({ form: 'bird', look: look({ crest }) });
  for (const plume of [...catalog.plume, 'auto']) out.push({ form: 'bird', look: look({ plume }) });
  for (const pin of catalog.pin)
    out.push({
      form: 'chick',
      look: look({ deco: { pin: pin === 'none' ? null : pin, chest: null, cheek: false } }),
    });
  for (const chest of catalog.chest)
    out.push({
      form: 'chick',
      look: look({ deco: { pin: null, chest: chest === 'none' ? null : chest, cheek: true } }),
    });
  for (const prop of catalog.prop) out.push({ form: 'fledgling', look: look({ prop }) });
  let seed = 12345;
  const rand = (list: readonly string[]) => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return list[(seed >>> 8) % list.length]!;
  };
  for (let i = 0; i < 40; i += 1) {
    const pin = rand(catalog.pin);
    const chest = rand(catalog.chest);
    out.push({
      form: rand(catalog.form),
      look: {
        body: rand(catalog.body),
        crest: rand(catalog.crest),
        plume: rand([...catalog.plume, 'auto']),
        deco: {
          pin: pin === 'none' ? null : pin,
          chest: chest === 'none' ? null : chest,
          cheek: i % 2 === 0,
        },
        prop: rand([...catalog.prop, 'auto']),
      },
    });
  }
  return out;
}

const dtoText = (patch: Record<string, unknown> = {}, root: Record<string, unknown> = {}) =>
  JSON.stringify({
    format: 'hobong-appearance',
    version: 1,
    appearance: { ...defaultAppearance(C).appearance, ...patch },
    ...root,
  });

describe('외형 계약 v1', () => {
  it('열거값은 규칙 데이터에서 오고, 기본 호봉이는 그 안의 값이다', () => {
    expect(catalog.form).toEqual(['egg', 'chick', 'fledgling', 'bird', 'phoenix']);
    expect(catalog.plume).not.toContain('auto');
    const dto = defaultAppearance(C);
    expect(parseAppearance(serializeAppearance(dto), C)).toEqual({ ok: true, value: dto });
    expect(dto.appearance).toMatchObject({
      form: 'egg',
      body: 'sunny',
      crest: 'red',
      pin: 'none',
      prop: 'none',
    });
  });

  it('앱 모습 → DTO → 다시 그린 모습이 색·장식·소품·픽셀까지 같다', () => {
    for (const { form, look: l } of samples()) {
      const app = resolveLook(C, form, 1, 'work', l);
      const dto = appearanceOf(app);
      const text = serializeAppearance(dto);
      const parsed = parseAppearance(text, C);
      expect(parsed.ok, text).toBe(true);
      if (!parsed.ok) continue;
      const world = resolveLook(
        C,
        parsed.value.appearance.form,
        1,
        'work',
        characterLookOf(parsed.value),
      );
      const ids = (x: typeof app) => ({
        form: x.form.id,
        body: x.custom.body.id,
        crest: x.custom.crest.id,
        plume: x.custom.plume.id,
        pin: x.custom.pin?.id ?? null,
        chest: x.custom.chest?.id ?? null,
        cheek: x.custom.cheek !== null,
        prop: x.custom.prop?.id ?? null,
      });
      expect(ids(world), text).toEqual(ids(app));
      expect(world.paint).toEqual(app.paint);
      expect(poseOf(world, { plain: true })?.pixels, text).toEqual(
        poseOf(app, { plain: true })?.pixels,
      );
    }
  });

  it("'알아서' 소품은 고른 직렬의 소품 테마로 풀어서 담는다(직렬 이름은 담지 않는다)", () => {
    const owner: PropOwner = { bySeries: true, theme: 'stethoscope' };
    const app = resolveLook(C, 'bird', 3, 'work', look({ prop: 'auto' }), owner);
    const dto = appearanceOf(app);
    expect(dto.appearance.prop).toBe(app.custom.prop?.id ?? 'none');
    const world = resolveLook(C, 'bird', 3, 'work', characterLookOf(dto));
    expect(world.custom.prop?.id ?? null).toBe(app.custom.prop?.id ?? null);
  });

  it('인사 정보 감시값이 DTO 에 0건이다', () => {
    // 감시값: 호봉(27)·임용일·닉네임·직렬 이름·직급 이름. DTO 는 이것들을 받지도 않는다
    const app = resolveLook(C, 'phoenix', 27, 'payday', look({ prop: 'auto' }), {
      bySeries: true,
      theme: 'compass',
    });
    const text = serializeAppearance(appearanceOf(app));
    for (const sentinel of [
      '27',
      '2011',
      '03-14',
      '감시닉네임',
      '행정',
      '주무관',
      '사무관',
      '호봉',
      'step',
      'rank',
      'nickname',
      'payday',
    ])
      expect(text).not.toContain(sentinel);
    // 숫자는 외형 규격 버전 하나뿐이다.
    expect(text.match(/\d/g)).toEqual(['2']);
    expect(Object.keys(JSON.parse(text).appearance).sort()).toEqual([
      'body',
      'cheek',
      'chest',
      'crest',
      'form',
      'glasses',
      'pin',
      'plume',
      'prop',
    ]);
  });

  const bad: [string, string][] = [
    // 앞에 공백을 붙여 8 KiB 를 넘긴다(JSON 으로는 여전히 올바르다)
    ['8 KiB 초과', ' '.repeat(APPEARANCE_MAX_BYTES) + dtoText()],
    ['BOM', String.fromCharCode(0xfeff) + dtoText()],
    ['중복 키', dtoText().replace('"version":1', '"version":1,"version":1')],
    ['이스케이프한 중복 키', dtoText().replace('"form":', '"f\\u006frm":"egg","form":')],
    ['깊은 중첩', dtoText({ body: { id: 'sunny' } })],
    ['배열', dtoText({ prop: ['book'] })],
    ['__proto__', dtoText().replace('"version":1', '"version":1,"__proto__":{}')],
    ['constructor 키', dtoText({ constructor: 'x' })],
    ['알 수 없는 키(최상위)', dtoText({}, { nickname: '감시닉네임' })],
    ['알 수 없는 키(외형)', dtoText({ step: 27 })],
    ['빠진 키', dtoText().replace(',"cheek":false', '')],
    ['미래 버전', dtoText({}, { version: 3 })],
    ['v2 안경 없음', dtoText({}, { version: 2 })],
    ['v2 안경 잘못된 값', dtoText({ glasses: false }, { version: 2 })],
    ['문자열 버전', dtoText({}, { version: '1' })],
    ['다른 형식', dtoText({}, { format: 'hobong-backup' })],
    ['모르는 형태', dtoText({ form: 'dragon' })],
    ['모르는 색', dtoText({ body: 'neon' })],
    ["'알아서' 깃(풀지 않은 값)", dtoText({ plume: 'auto' })],
    ['슬롯이 다른 장식', dtoText({ pin: 'heart' })],
    ['볼 터치가 글자', dtoText({ cheek: 'true' })],
    ['자유 문자열 소품', dtoText({ prop: 'https://example.com/a.png' })],
    ['뒤에 붙은 글자', dtoText() + 'x'],
    ['JSON 아님', '{format:'],
    ['최상위 배열', '[]'],
    ['null', 'null'],
  ];
  it.each(bad)('거절: %s', (_name, raw) => {
    const result = parseAppearance(raw, C);
    expect(result.ok).toBe(false);
    expect(appearanceOrDefault(raw, C)).toEqual(defaultAppearance(C));
  });

  it('받은 객체를 그대로 쓰지 않고 새로 만든다', () => {
    const parsed = parseAppearance(dtoText({ body: 'sky' }), C);
    expect(parsed.ok && parsed.value.appearance.body).toBe('sky');
    expect(Object.getPrototypeOf(parsed.ok ? parsed.value : null)).toBe(Object.prototype);
    expect(appearanceOrDefault(null, C)).toEqual(defaultAppearance(C));
  });

  it('저장 키는 모두 지우기에 함께 지워진다(데이터에서 다시 만든다)', () => {
    expect(APPEARANCE_KEY).toBe('hobong.appearance.v1');
    const store = memoryStore();
    store.setItem(KEYS.data, '{}');
    store.setItem(APPEARANCE_KEY, serializeAppearance(defaultAppearance(C) as AppearanceDto));
    clearAll(store);
    expect(store.getItem(APPEARANCE_KEY)).toBeNull();
  });
});

it('round-trips glasses through standalone 2D pixels and actual 3D accessory geometry', () => {
  for (const form of catalog.form) {
    const worn = resolveLook(C, form, 6, 'work', look());
    const removed = resolveLook(C, form, 6, 'work', look({ glassesOff: true }));
    for (const [app, expected] of [
      [worn, true],
      [removed, false],
    ] as const) {
      const dto = appearanceOf(app);
      expect(dto.version).toBe(expected ? 2 : 1);
      const parsed = parseAppearance(serializeAppearance(dto), C);
      expect(parsed.ok).toBe(true);
      if (!parsed.ok) continue;
      const world = appearanceLook(parsed.value, C);
      expect(world.parts.some((part) => part.sprite === 'item-glasses')).toBe(expected);
      expect(rigProps(world, C.palette).some((part) => part.sprite === 'item-glasses')).toBe(
        expected,
      );
    }
    const standaloneWorn = appearanceLook(appearanceOf(worn), C);
    const standaloneRemoved = appearanceLook(appearanceOf(removed), C);
    const dressedRig = createBirdRig(standaloneWorn, C.palette);
    const plainRig = createBirdRig(standaloneRemoved, C.palette);
    expect(dressedRig.glassesMesh).toBe(true);
    expect(plainRig.glassesMesh).toBe(false);
    expect(dressedRig.accessoryCount).toBe(plainRig.accessoryCount + 1);
    expect(dressedRig.indices.length).toBeGreaterThan(plainRig.indices.length);
    expect(poseOf(standaloneWorn, { plain: true })?.pixels).not.toEqual(
      poseOf(standaloneRemoved, { plain: true })?.pixels,
    );
  }
});
