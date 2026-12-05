/**
 * 호봉월드 콘텐츠 데이터(`data/world/*.json`) 검증기(docs/world BACKLOG W0-09, WD-006).
 *
 * 데이터는 빌드에 그대로 들어가므로 실행 중에는 다시 검사하지 않는다. 대신 단위 테스트
 * (`tests/unit/world-content.test.ts`)가 이 검증기로 실제 파일을 검사하고, 한 줄이라도 틀리면
 * 그 파일과 ID를 짚어 실패한다. 작성 규칙은 `data/world/README.md` 에 있다.
 *
 * 이 파일은 DOM·저장소를 만지지 않는다(순수 함수).
 */

export const PLACES_FILE = 'data/world/places.json';
export const ITEMS_FILE = 'data/world/items.json';

/** 한 데이터 파일이 담을 수 있는 종류. ID 는 `종류.이름` 이다 */
export const KINDS_BY_FILE = {
  [PLACES_FILE]: ['place'],
  [ITEMS_FILE]: ['fish', 'decor'],
} as const;

export const ID_PATTERN = /^([a-z]+)\.([a-z][a-z0-9-]*)$/;
export const NAME_MAX = 40;
export const TEXT_MAX = 80;
/** 장소 태그로 쓸 수 있는 값 */
export const PLACE_TAGS = ['water'] as const;

/**
 * 실존 게임·상표 이름. 월드는 장르와 메커닉만 참고하고 이름·캐릭터·그림·음악·맵은 옮기지 않는다
 * (WD-007). 콘텐츠 문구에 이 낱말이 들어가면 실패한다. 대소문자·띄어쓰기를 무시하고 찾는다.
 */
export const BANNED_TERMS = [
  '닌텐도',
  'nintendo',
  '젤다',
  'zelda',
  '하이랄',
  'hyrule',
  '동물의숲',
  '모여봐요',
  'animalcrossing',
  '너굴',
  'tomnook',
  '포켓몬',
  'pokemon',
  '마리오',
  'mario',
  'gta',
  '그랜드테프트오토',
  'grandtheftauto',
  '락스타',
  'rockstar',
  '마인크래프트',
  'minecraft',
  '스타듀',
  'stardew',
  '타이니룸',
  'tinyroom',
] as const;

export interface ContentError {
  file: string;
  /** 문제가 있는 항목의 ID. 파일 전체 문제면 '-' */
  id: string;
  message: string;
}

export interface PlaceData {
  id: string;
  x: number;
  y: number;
  name: string;
  mark: string;
  line: string;
  scenery: string;
  tags: string[];
}

export interface ItemData {
  id: string;
  name: string;
  desc: string;
  habitat?: string[];
}

export interface CheckOptions {
  /** 장소 좌표가 걸을 수 있는 칸인지(지도는 코드에 있다). 주지 않으면 좌표 범위만 본다 */
  walkable?: (x: number, y: number) => boolean;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** 해요체로 끝나는 문장인가: 마지막 글자가 '요' 이고 뒤에 마침표·느낌표·물음표 하나 */
export function isHaeyo(text: string): boolean {
  return /요[.!?]$/.test(text.trim());
}

/** 금지어가 들어 있으면 그 낱말, 없으면 null */
export function bannedTerm(text: string): string | null {
  const plain = text.toLowerCase().replace(/[\s\-_·.]/g, '');
  return BANNED_TERMS.find((term) => plain.includes(term)) ?? null;
}

function checkKeys(
  file: string,
  id: string,
  value: Record<string, unknown>,
  required: readonly string[],
  optional: readonly string[],
  errors: ContentError[],
): void {
  for (const key of required)
    if (!(key in value)) errors.push({ file, id, message: `'${key}' 가 없어요.` });
  for (const key of Object.keys(value))
    if (!required.includes(key) && !optional.includes(key))
      errors.push({ file, id, message: `알 수 없는 키 '${key}' 예요.` });
}

function checkText(
  file: string,
  id: string,
  field: string,
  value: unknown,
  max: number,
  sentence: boolean,
  errors: ContentError[],
): void {
  if (typeof value !== 'string' || value.trim() === '' || value !== value.trim()) {
    errors.push({ file, id, message: `'${field}' 는 앞뒤 공백 없는 글자여야 해요.` });
    return;
  }
  if ([...value].length > max)
    errors.push({ file, id, message: `'${field}' 가 ${max}자를 넘어요(${[...value].length}자).` });
  if (sentence && !isHaeyo(value))
    errors.push({ file, id, message: `'${field}' 는 해요체로 끝나야 해요: ${value}` });
  const banned = bannedTerm(value);
  if (banned) errors.push({ file, id, message: `'${field}' 에 금지어 '${banned}' 가 있어요.` });
}

function checkEnvelope(
  file: keyof typeof KINDS_BY_FILE,
  raw: unknown,
  listKey: string,
  errors: ContentError[],
): Record<string, unknown>[] {
  if (!isRecord(raw)) {
    errors.push({ file, id: '-', message: '최상위가 객체가 아니에요.' });
    return [];
  }
  if (raw.version !== 1)
    errors.push({ file, id: '-', message: `version 은 1 이어야 해요(${String(raw.version)}).` });
  for (const key of Object.keys(raw))
    if (key !== 'version' && key !== listKey)
      errors.push({ file, id: '-', message: `알 수 없는 키 '${key}' 예요.` });
  const list = raw[listKey];
  if (!Array.isArray(list)) {
    errors.push({ file, id: '-', message: `'${listKey}' 배열이 없어요.` });
    return [];
  }
  return list.map((entry, index) => {
    if (isRecord(entry)) return entry;
    errors.push({ file, id: `#${index}`, message: '항목이 객체가 아니에요.' });
    return {};
  });
}

/**
 * 장소·물건 데이터를 함께 검사한다. 문제가 없으면 빈 배열.
 * 검사: 형식, ID 형식(`종류.이름`)·파일별 종류·전역 유일, 참조 무결성(서식지 → 장소),
 * 문구 길이(이름 ≤ 40자, 설명 ≤ 80자), 해요체 어미, 금지어, 장소 좌표.
 */
export function checkWorldContent(
  input: { places: unknown; items: unknown },
  options: CheckOptions = {},
): ContentError[] {
  const errors: ContentError[] = [];
  const seen = new Map<string, string>();
  const places = checkEnvelope(PLACES_FILE, input.places, 'places', errors);
  const items = checkEnvelope(ITEMS_FILE, input.items, 'items', errors);

  const checkId = (
    file: keyof typeof KINDS_BY_FILE,
    entry: Record<string, unknown>,
    index: number,
  ) => {
    const id = typeof entry.id === 'string' ? entry.id : `#${index}`;
    const match = typeof entry.id === 'string' ? ID_PATTERN.exec(entry.id) : null;
    if (!match) {
      errors.push({ file, id, message: `ID 는 '종류.이름'(영문 소문자·숫자·-) 이어야 해요.` });
      return id;
    }
    const kinds: readonly string[] = KINDS_BY_FILE[file];
    if (!kinds.includes(match[1]!))
      errors.push({ file, id, message: `이 파일에는 ${kinds.join('·')} 종류만 둘 수 있어요.` });
    const other = seen.get(id);
    if (other) errors.push({ file, id, message: `ID 가 겹쳐요(${other}).` });
    else seen.set(id, file);
    return id;
  };

  const placeIds = new Set<string>();
  places.forEach((entry, index) => {
    const id = checkId(PLACES_FILE, entry, index);
    placeIds.add(id);
    checkKeys(
      PLACES_FILE,
      id,
      entry,
      ['id', 'x', 'y', 'name', 'mark', 'line', 'scenery', 'tags'],
      [],
      errors,
    );
    checkText(PLACES_FILE, id, 'name', entry.name, NAME_MAX, false, errors);
    checkText(PLACES_FILE, id, 'line', entry.line, TEXT_MAX, true, errors);
    checkText(PLACES_FILE, id, 'scenery', entry.scenery, TEXT_MAX, true, errors);
    if (typeof entry.mark !== 'string' || [...entry.mark].length !== 1)
      errors.push({ file: PLACES_FILE, id, message: "'mark' 는 글자 하나여야 해요." });
    const { x, y } = entry;
    if (!Number.isInteger(x) || !Number.isInteger(y) || (x as number) < 0 || (y as number) < 0)
      errors.push({ file: PLACES_FILE, id, message: '좌표(x, y)는 0 이상의 정수여야 해요.' });
    else if (options.walkable && !options.walkable(x as number, y as number))
      errors.push({
        file: PLACES_FILE,
        id,
        message: `(${String(x)}, ${String(y)}) 는 걸을 수 없는 칸이에요.`,
      });
    if (
      !Array.isArray(entry.tags) ||
      !entry.tags.every((t) => (PLACE_TAGS as readonly unknown[]).includes(t))
    )
      errors.push({
        file: PLACES_FILE,
        id,
        message: `'tags' 는 ${PLACE_TAGS.join('·')} 만 담을 수 있어요.`,
      });
  });
  const coords = new Map<string, string>();
  for (const entry of places) {
    if (typeof entry.id !== 'string' || !Number.isInteger(entry.x) || !Number.isInteger(entry.y))
      continue;
    const key = `${String(entry.x)},${String(entry.y)}`;
    const other = coords.get(key);
    if (other)
      errors.push({ file: PLACES_FILE, id: entry.id, message: `${other} 와 같은 칸에 있어요.` });
    else coords.set(key, entry.id);
  }

  items.forEach((entry, index) => {
    const id = checkId(ITEMS_FILE, entry, index);
    const fish = id.startsWith('fish.');
    checkKeys(
      ITEMS_FILE,
      id,
      entry,
      fish ? ['id', 'name', 'desc', 'habitat'] : ['id', 'name', 'desc'],
      [],
      errors,
    );
    checkText(ITEMS_FILE, id, 'name', entry.name, NAME_MAX, false, errors);
    checkText(ITEMS_FILE, id, 'desc', entry.desc, TEXT_MAX, true, errors);
    if (!fish) return;
    const habitat = entry.habitat;
    if (!Array.isArray(habitat) || habitat.length === 0) {
      errors.push({ file: ITEMS_FILE, id, message: "'habitat' 은 장소 ID 하나 이상이어야 해요." });
      return;
    }
    for (const ref of habitat)
      if (typeof ref !== 'string' || !placeIds.has(ref))
        errors.push({ file: ITEMS_FILE, id, message: `서식지 '${String(ref)}' 는 없는 장소예요.` });
  });

  return errors;
}

/** `종류.이름` 에서 이름(저장 형식의 짧은 ID). 형식이 아니면 그대로 */
export function shortId(id: string): string {
  return ID_PATTERN.exec(id)?.[2] ?? id;
}
