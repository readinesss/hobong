/**
 * 호봉 외형 계약 v1(docs/world BACKLOG W0-05, WD-003).
 *
 * 앱과 호봉월드(그리고 앞으로의 다른 산출물) 사이에는 이 외형 DTO 하나만 오간다. 성장 형태, 몸·볏·깃 색,
 * 장식, 손 소품을 `data/character.json` 의 고정 열거값으로만 담는다. 호봉·직급·임용일·직렬·닉네임 같은
 * 인사 정보, 자유 문자열·URL·날짜·ID 는 넣지 않는다.
 *
 * - 같은 출처: 앱이 외형이 바뀔 때마다 `hobong.appearance.v1` 키에 DTO 를 쓴다(`sync.ts`).
 * - 다른 출처: 설정의 꾸미기 창에서 외형 파일(`hobong-egg-v1.json`)을 내보낸다.
 * - 읽는 쪽은 `parseAppearance` 로만 읽는다. 8 KiB 초과, BOM, 중복 키, 깊은 중첩, 배열, 알 수 없는 키·버전·값,
 *   `__proto__` 같은 키를 거절하고, 받은 객체를 복사하지 않고 새 DTO 를 만든다. 거절되면 기본 호봉이를 쓴다.
 *
 * 이 파일은 DOM·저장소를 만지지 않는다(순수 함수).
 */
import { resolveLook, type CharacterRules, type Look } from '../../lib/character/look.ts';
import type { CharacterLook } from '../../lib/store/schema.ts';

export const APPEARANCE_FORMAT = 'hobong-appearance';
export const APPEARANCE_VERSION = 1;
export const APPEARANCE_KEY = 'hobong.appearance.v1';
export const APPEARANCE_FILE = 'hobong-egg-v1.json';
/** 원문 바이트 상한(UTF-8) */
export const APPEARANCE_MAX_BYTES = 8 * 1024;

export interface AppearanceDto {
  format: typeof APPEARANCE_FORMAT;
  version: typeof APPEARANCE_VERSION | 2;
  appearance: {
    /** 성장 형태(character.json forms) */
    form: string;
    /** 몸 색(custom.bodies) */
    body: string;
    /** 볏 색(custom.crests) */
    crest: string;
    /** 실제로 칠한 깃 색(custom.plumes, '알아서'는 풀어서 담는다) */
    plume: string;
    /** 머리핀(custom.decos slot pin) 또는 'none' */
    pin: string;
    /** 가슴 배지(slot chest) 또는 'none' */
    chest: string;
    /** 볼 터치 */
    cheek: boolean;
    /** 손 소품(custom.props) 또는 'none'. 호봉에 따라 드는 소품(결재판)은 담지 않는다 */
    prop: string;
    /** v2 only: visible glasses choice; no pay step or personnel data. */
    glasses?: true;
  };
}

const ROOT_KEYS = ['appearance', 'format', 'version'] as const;
const APPEARANCE_KEYS = [
  'body',
  'cheek',
  'chest',
  'crest',
  'form',
  'pin',
  'plume',
  'prop',
] as const;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/** 칸마다 쓸 수 있는 값(규칙 데이터에서 만든다) */
export interface AppearanceCatalog {
  form: readonly string[];
  body: readonly string[];
  crest: readonly string[];
  plume: readonly string[];
  pin: readonly string[];
  chest: readonly string[];
  prop: readonly string[];
}

export function appearanceCatalog(rules: CharacterRules): AppearanceCatalog {
  const decos = (slot: string) => [
    'none',
    ...rules.custom.decos.filter((d) => d.slot === slot).map((d) => d.id),
  ];
  return {
    form: rules.forms.map((f) => f.id),
    body: rules.custom.bodies.map((b) => b.id),
    crest: rules.custom.crests.map((c) => c.id),
    plume: rules.custom.plumes.filter((p) => p.id !== 'auto').map((p) => p.id),
    pin: decos('pin'),
    chest: decos('chest'),
    prop: ['none', ...rules.custom.props.map((p) => p.id)],
  };
}

/** 앱이 그린 모습(Look) → 외형 DTO. 해석이 끝난 값(실제로 칠한 색·장식·소품)만 옮긴다 */
export function appearanceOf(look: Look): AppearanceDto {
  const c = look.custom;
  const glasses = look.glassesEquipped ?? look.wearing.some((item) => item.id === 'glasses');
  return {
    format: APPEARANCE_FORMAT,
    version: glasses ? 2 : APPEARANCE_VERSION,
    appearance: {
      form: look.form.id,
      body: c.body.id,
      crest: c.crest.id,
      plume: c.plume.id,
      pin: c.pin?.id ?? 'none',
      chest: c.chest?.id ?? 'none',
      cheek: c.cheek !== null,
      prop: c.prop?.id ?? 'none',
      ...(glasses ? { glasses: true as const } : {}),
    },
  };
}

/** 외형 DTO → 그리기에 쓰는 꾸미기 값. resolveLook(rules, dto.appearance.form, …, 이 값) 으로 그린다 */
export function characterLookOf(dto: AppearanceDto): CharacterLook {
  const a = dto.appearance;
  return {
    body: a.body,
    crest: a.crest,
    plume: a.plume,
    deco: {
      pin: a.pin === 'none' ? null : a.pin,
      chest: a.chest === 'none' ? null : a.chest,
      cheek: a.cheek,
    },
    prop: a.prop,
  };
}

/** Reconstruct only cosmetics, never infer a pay step from a transferred appearance. */
export function appearanceLook(dto: AppearanceDto, rules: CharacterRules): Look {
  return resolveLook(
    rules,
    dto.appearance.form,
    1,
    'work',
    characterLookOf(dto),
    {},
    dto.appearance.glasses === true,
  );
}

/** 기본 호봉이(외형이 없거나 거절됐을 때) */
export function defaultAppearance(rules: CharacterRules): AppearanceDto {
  const first = (list: readonly string[]) => list[0] ?? 'none';
  const catalog = appearanceCatalog(rules);
  const sunny = catalog.body.includes('sunny') ? 'sunny' : first(catalog.body);
  const body = rules.custom.bodies.find((b) => b.id === sunny);
  return {
    format: APPEARANCE_FORMAT,
    version: APPEARANCE_VERSION,
    appearance: {
      form: first(catalog.form),
      body: sunny,
      crest: catalog.crest.includes('red') ? 'red' : first(catalog.crest),
      plume:
        body?.autoPlume && catalog.plume.includes(body.autoPlume)
          ? body.autoPlume
          : first(catalog.plume),
      pin: 'none',
      chest: 'none',
      cheek: false,
      prop: 'none',
    },
  };
}

/** 저장·내보내기용 문자열. 키 순서가 늘 같다 */
export function serializeAppearance(dto: AppearanceDto): string {
  const a = dto.appearance;
  return JSON.stringify({
    format: dto.format,
    version: dto.version,
    appearance: {
      form: a.form,
      body: a.body,
      crest: a.crest,
      plume: a.plume,
      pin: a.pin,
      chest: a.chest,
      cheek: a.cheek,
      prop: a.prop,
      ...(dto.version === 2 && a.glasses === true ? { glasses: true } : {}),
    },
  });
}

export type ParseResult = { ok: true; value: AppearanceDto } | { ok: false; reason: string };

/**
 * JSON 원문의 구조를 미리 본다: 객체 안의 키 중복(이스케이프를 푼 뒤 비교), 금지 키, 객체 깊이(2 초과),
 * 배열. JSON.parse 는 중복 키를 조용히 덮어쓰므로 원문에서 본다. 문법 오류는 JSON.parse 가 잡는다.
 */
function scanStructure(raw: string): string | null {
  const stack: { keys: Set<string> }[] = [];
  let expectKey = false;
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch === '{') {
      stack.push({ keys: new Set() });
      if (stack.length > 2) return '중첩이 너무 깊어요.';
      expectKey = true;
    } else if (ch === '}') {
      stack.pop();
      expectKey = false;
    } else if (ch === '[') {
      return '배열은 쓸 수 없어요.';
    } else if (ch === ',') {
      expectKey = stack.length > 0;
    } else if (ch === '"') {
      let j = i + 1;
      while (j < raw.length && raw[j] !== '"') j += raw[j] === '\\' ? 2 : 1;
      if (j >= raw.length) return null; // 닫히지 않은 글자: JSON.parse 가 거절한다
      const token = raw.slice(i, j + 1);
      i = j;
      if (!expectKey) continue;
      expectKey = false;
      let key: string;
      try {
        key = JSON.parse(token) as string;
      } catch {
        return null;
      }
      const top = stack[stack.length - 1];
      if (!top) continue;
      if (FORBIDDEN_KEYS.has(key)) return `쓸 수 없는 키 '${key}' 가 있어요.`;
      if (top.keys.has(key)) return `키 '${key}' 가 겹쳐요.`;
      top.keys.add(key);
    }
  }
  return null;
}

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' &&
  v !== null &&
  !Array.isArray(v) &&
  Object.getPrototypeOf(v) === Object.prototype;

function sameKeys(value: Record<string, unknown>, keys: readonly string[]): boolean {
  const own = Object.keys(value).sort();
  return own.length === keys.length && own.every((k, i) => k === keys[i]);
}

/** 외형 원문(저장 키 값이나 파일 내용)을 엄격하게 읽는다 */
export function parseAppearance(raw: string, rules: CharacterRules): ParseResult {
  const fail = (reason: string): ParseResult => ({ ok: false, reason });
  if (typeof raw !== 'string') return fail('글자가 아니에요.');
  if (new TextEncoder().encode(raw).length > APPEARANCE_MAX_BYTES) return fail('8 KiB 를 넘어요.');
  if (raw.charCodeAt(0) === 0xfeff) return fail('BOM 으로 시작해요.');
  const structure = scanStructure(raw);
  if (structure) return fail(structure);
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return fail('JSON 이 아니에요.');
  }
  if (!isPlainObject(parsed) || !sameKeys(parsed, ROOT_KEYS))
    return fail('최상위 키가 맞지 않아요.');
  if (parsed.format !== APPEARANCE_FORMAT) return fail('외형 파일이 아니에요.');
  if (parsed.version !== APPEARANCE_VERSION && parsed.version !== 2)
    return fail('모르는 버전이에요.');
  const a = parsed.appearance;
  const keys = parsed.version === 2 ? [...APPEARANCE_KEYS, 'glasses'].sort() : APPEARANCE_KEYS;
  if (!isPlainObject(a) || !sameKeys(a, keys)) return fail('외형 키가 맞지 않아요.');
  if (parsed.version === 2 && a.glasses !== true) return fail('안경 값이 맞지 않아요.');
  const catalog = appearanceCatalog(rules);
  const pick = (field: keyof AppearanceCatalog): string | null => {
    const v = a[field];
    return typeof v === 'string' && catalog[field].includes(v) ? v : null;
  };
  const form = pick('form');
  const body = pick('body');
  const crest = pick('crest');
  const plume = pick('plume');
  const pin = pick('pin');
  const chest = pick('chest');
  const prop = pick('prop');
  if (!form || !body || !crest || !plume || !pin || !chest || !prop || typeof a.cheek !== 'boolean')
    return fail('모르는 값이 있어요.');
  // 받은 객체를 그대로 쓰지 않고 새로 만든다
  return {
    ok: true,
    value: {
      format: APPEARANCE_FORMAT,
      version: parsed.version,
      appearance: {
        form,
        body,
        crest,
        plume,
        pin,
        chest,
        cheek: a.cheek,
        prop,
        ...(parsed.version === 2 ? { glasses: true as const } : {}),
      },
    },
  };
}

/** 읽기에 실패하면 기본 호봉이 */
export function appearanceOrDefault(raw: string | null, rules: CharacterRules): AppearanceDto {
  if (raw === null) return defaultAppearance(rules);
  const result = parseAppearance(raw, rules);
  return result.ok ? result.value : defaultAppearance(rules);
}
