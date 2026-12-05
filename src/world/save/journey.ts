import { readPostcards, type PlaceId } from '../../lib/game/world.ts';
import { readScenery, type SceneryId } from '../../lib/game/world-scenery.ts';
import { emptyWorldLife, readWorldLife, type WorldLife } from '../../lib/game/world-life.ts';
import type { KeyValueStore } from '../../lib/store/storage.ts';

export const WORLD_SAVE = 'hobong.world.v1';
export const WORLD_CORRUPT = 'hobong.world.corrupt';
const LEGACY = {
  postcards: 'hobong.world-postcards.v1',
  scenery: 'hobong.world-scenery.v1',
  life: 'hobong.world-life.v1',
} as const;
export const JOURNEY_FILE = 'hobong-journey-v1.json';
export const MAX_JOURNEY_BYTES = 16 * 1024;

export interface Journey {
  postcards: PlaceId[];
  scenery: SceneryId[];
  life: WorldLife;
}
export interface WorldSnapshot {
  data: Journey | null;
  undo: Journey | null;
  notice: string;
  writable: boolean;
}

const recovered =
  '읽을 수 없는 기록의 원문을 이 기기에 따로 보관했어요. 나머지 기록은 계속 쓸 수 있어요.';
const unknown = '이 버전에서 지원하지 않는 월드 기록이에요. 새 버전에서 열어 주세요.';
function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function sections(value: Record<string, unknown>) {
  return {
    postcards: readPostcards(JSON.stringify(value.postcards) ?? ''),
    scenery: readScenery(JSON.stringify(value.scenery) ?? ''),
    life: readWorldLife(JSON.stringify(value.life) ?? ''),
  };
}
function complete(value: Record<string, unknown>): Journey | null {
  const { postcards, scenery, life } = sections(value);
  return postcards && scenery && life ? { postcards, scenery, life } : null;
}
export function journeyText(data: Journey): string {
  return JSON.stringify({
    format: 'hobong-journey',
    version: 1,
    postcards: data.postcards,
    scenery: data.scenery,
    life: {
      garden: data.life.garden,
      decoration: data.life.decoration,
      fish: data.life.fish,
      greeted: data.life.greeted,
    },
  });
}
export function parseJourney(raw: string): Journey | null {
  if (raw.length > MAX_JOURNEY_BYTES) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (
      !object(value) ||
      value.format !== 'hobong-journey' ||
      value.version !== 1 ||
      Object.keys(value).sort().join(',') !== 'format,life,postcards,scenery,version'
    )
      return null;
    return complete(value);
  } catch {
    return null;
  }
}
function preserve(store: KeyValueStore, original: string) {
  const previous = store.getItem(WORLD_CORRUPT);
  const list: unknown = previous === null ? [] : JSON.parse(previous);
  if (!Array.isArray(list) || !list.every((item) => typeof item === 'string'))
    throw new Error('이전 손상 원문을 보존할 수 없어 기록을 그대로 두었어요.');
  if (list.includes(original)) return;
  const archive = JSON.stringify([...list, original]);
  if (new Blob([archive]).size > 1024 * 1024)
    throw new Error('손상 원문을 보관할 공간이 부족해 기록을 그대로 두었어요.');
  store.setItem(WORLD_CORRUPT, archive);
}
function write(store: KeyValueStore, data: Journey, undo: Journey | null) {
  store.setItem(WORLD_SAVE, JSON.stringify({ version: 1, ...data, ...(undo ? { undo } : {}) }));
}

/** Caller holds the same origin-wide lock for migration, subsequent reads and writes. */
export function loadJourney(store: KeyValueStore): WorldSnapshot {
  const raw = store.getItem(WORLD_SAVE);
  let data: Journey;
  let undo: Journey | null = null;
  let notice = '';
  if (raw === null) {
    const legacy = {
      postcards: store.getItem(LEGACY.postcards),
      scenery: store.getItem(LEGACY.scenery),
      life: store.getItem(LEGACY.life),
    };
    const postcards = readPostcards(legacy.postcards);
    const scenery = readScenery(legacy.scenery);
    const life = readWorldLife(legacy.life);
    data = { postcards: postcards ?? [], scenery: scenery ?? [], life: life ?? emptyWorldLife() };
    if (Object.values(legacy).some((v) => v !== null)) {
      if (!postcards || !scenery || !life) {
        preserve(store, JSON.stringify(legacy));
        notice = recovered;
      }
      write(store, data, null);
      for (const name of Object.keys(LEGACY) as (keyof Journey)[]) {
        if (legacy[name] !== null && store.getItem(LEGACY[name]) === legacy[name])
          store.removeItem(LEGACY[name]);
      }
    }
  } else {
    let value: unknown;
    try {
      value = raw.length <= MAX_JOURNEY_BYTES ? JSON.parse(raw) : undefined;
    } catch {
      value = undefined;
    }
    // A large or unrecognised envelope may belong to a newer application.
    if (
      raw.length > MAX_JOURNEY_BYTES ||
      (object(value) &&
        (value.version !== 1 ||
          Object.keys(value).some(
            (k) => !['version', 'postcards', 'scenery', 'life', 'undo'].includes(k),
          )))
    ) {
      return {
        data: object(value) ? complete(value) : null,
        undo: null,
        writable: false,
        notice: unknown,
      };
    }
    const parts = object(value) ? sections(value) : null;
    data = {
      postcards: parts?.postcards ?? [],
      scenery: parts?.scenery ?? [],
      life: parts?.life ?? emptyWorldLife(),
    };
    const hasUndo = object(value) && 'undo' in value;
    if (object(value) && object(value.undo)) undo = complete(value.undo);
    if (!parts?.postcards || !parts.scenery || !parts.life || (hasUndo && !undo)) {
      preserve(store, raw);
      write(store, data, undo);
      notice = recovered;
    }
  }
  return {
    data,
    undo,
    writable: true,
    notice: notice || (store.getItem(WORLD_CORRUPT) !== null ? recovered : ''),
  };
}

export type JourneyChange =
  | { kind: 'edit'; apply: (current: Journey) => Journey }
  | { kind: 'import'; expected: Journey; incoming: Journey }
  | { kind: 'undo'; expected: Journey; previous: Journey };

export function updateJourney(store: KeyValueStore, change: JourneyChange): WorldSnapshot {
  const snapshot = loadJourney(store);
  const current = snapshot.data;
  if (!snapshot.writable || !current) throw new Error(snapshot.notice);
  if (change.kind !== 'edit' && journeyText(current) !== journeyText(change.expected))
    throw new Error('그사이 월드 기록이 바뀌었어요. 최신 기록을 확인한 뒤 다시 선택해 주세요.');
  let next: Journey;
  if (change.kind === 'edit') next = change.apply(current);
  else if (change.kind === 'import') next = change.incoming;
  else {
    if (!snapshot.undo || journeyText(snapshot.undo) !== journeyText(change.previous))
      throw new Error('되돌릴 기록이 바뀌었어요.');
    next = snapshot.undo;
  }
  if (journeyText(next) === journeyText(current)) return snapshot;
  const undo = change.kind === 'import' ? current : null;
  write(store, next, undo);
  return { ...snapshot, data: next, undo };
}

export function unavailableJourney(): WorldSnapshot {
  return {
    data: null,
    undo: null,
    notice: '월드 저장소를 열 수 없어요. 브라우저의 저장 권한을 확인해 주세요.',
    writable: false,
  };
}
