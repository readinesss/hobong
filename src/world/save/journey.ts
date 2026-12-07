import { readPostcards, type PlaceId } from '../../lib/game/world.ts';
import { readScenery, type SceneryId } from '../../lib/game/world-scenery.ts';
import { emptyWorldLife, readWorldLife, type WorldLife } from '../../lib/game/world-life.ts';
import type { KeyValueStore } from '../../lib/store/storage.ts';
import { readInventory, type Inventory } from '../core/inventory.ts';

export const WORLD_SAVE = 'hobong.world.v1';
export const WORLD_CORRUPT = 'hobong.world.corrupt';
export const LEGACY = {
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
  inventory?: Inventory;
}
type LegacyRecords = Record<'postcards' | 'scenery' | 'life', string | null>;
interface LegacyConflict {
  token: string;
  incoming: Journey | null;
}
export interface WorldSnapshot {
  legacyConflict?: LegacyConflict;
  data: Journey | null;
  undo: Journey | null;
  notice: string;
  writable: boolean;
}

const recovered = '읽을 수 없거나 이전 버전과 달라진 기록의 원문을 이 기기에 따로 보관했어요.';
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
  const inventory = 'inventory' in value ? readInventory(value.inventory) : undefined;
  if (!postcards || !scenery || !life || inventory === null) return null;
  return { postcards, scenery, life, ...(inventory ? { inventory } : {}) };
}
export function journeyText(data: Journey): string {
  return JSON.stringify({
    format: 'hobong-journey',
    version: data.inventory ? 2 : 1,
    postcards: data.postcards,
    scenery: data.scenery,
    life: {
      garden: data.life.garden,
      decoration: data.life.decoration,
      fish: data.life.fish,
      greeted: data.life.greeted,
    },
    ...(data.inventory ? { inventory: data.inventory } : {}),
  });
}
/** JSON.parse accepts duplicate keys. Check decoded keys before interpreting values. */
function uniqueKeys(raw: string): boolean {
  const stack: (Set<string> | null)[] = [];
  const tokens = /"(?:[^"\\]|\\.)*"|[{}[\]]/g;
  for (const match of raw.matchAll(tokens)) {
    const token = match[0];
    if (token === '{' || token === '[') {
      stack.push(token === '{' ? new Set<string>() : null);
      if (stack.length > 5) return false;
    } else if (token === '}' || token === ']') {
      stack.pop();
    } else if (/^\s*:/.test(raw.slice((match.index ?? 0) + token.length))) {
      const keys = stack[stack.length - 1];
      const key: unknown = JSON.parse(token);
      if (
        !keys ||
        typeof key !== 'string' ||
        keys.has(key) ||
        ['__proto__', 'constructor', 'prototype'].includes(key)
      )
        return false;
      keys.add(key);
    }
  }
  return stack.length === 0;
}
export function parseJourney(raw: string): Journey | null {
  if (raw.length > MAX_JOURNEY_BYTES || new Blob([raw]).size > MAX_JOURNEY_BYTES) return null;
  try {
    const value: unknown = JSON.parse(raw.replace(/^\uFEFF/, ''));
    if (
      !object(value) ||
      !uniqueKeys(raw) ||
      value.format !== 'hobong-journey' ||
      !(
        (value.version === 1 &&
          Object.keys(value).sort().join(',') === 'format,life,postcards,scenery,version') ||
        (value.version === 2 &&
          Object.keys(value).sort().join(',') === 'format,inventory,life,postcards,scenery,version')
      )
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
  if (store.getItem(WORLD_CORRUPT) !== archive) throw new Error('원문 보관을 확인하지 못했어요.');
}
function readLegacy(store: KeyValueStore): LegacyRecords {
  return {
    postcards: store.getItem(LEGACY.postcards),
    scenery: store.getItem(LEGACY.scenery),
    life: store.getItem(LEGACY.life),
  };
}
const emptyLegacy = (): LegacyRecords => ({ postcards: null, scenery: null, life: null });
function legacyBaseline(value: unknown): LegacyRecords | null {
  if (!object(value) || Object.keys(value).sort().join(',') !== 'life,postcards,scenery')
    return null;
  const { postcards, scenery, life } = value;
  if (
    (postcards !== null && typeof postcards !== 'string') ||
    (scenery !== null && typeof scenery !== 'string') ||
    (life !== null && typeof life !== 'string')
  )
    return null;
  return { postcards, scenery, life };
}
function write(store: KeyValueStore, data: Journey, undo: Journey | null, legacy: LegacyRecords) {
  const version = data.inventory || undo?.inventory ? 2 : 1;
  const raw = JSON.stringify({ version, ...data, ...(undo ? { undo } : {}), legacy });
  if (new Blob([raw]).size > MAX_JOURNEY_BYTES)
    throw new Error('이전 기록이 너무 커요. 원본을 그대로 두었어요.');
  store.setItem(WORLD_SAVE, raw);
  if (store.getItem(WORLD_SAVE) !== raw) throw new Error('월드 기록 저장을 확인하지 못했어요.');
}
function conflict(
  current: Journey,
  baseline: LegacyRecords,
  legacy: LegacyRecords,
): LegacyConflict | undefined {
  if (JSON.stringify(baseline) === JSON.stringify(legacy)) return undefined;
  // A disappearing old key is not a command to delete new progress.
  const postcards =
    legacy.postcards !== baseline.postcards && legacy.postcards !== null
      ? readPostcards(legacy.postcards)
      : current.postcards;
  const scenery =
    legacy.scenery !== baseline.scenery && legacy.scenery !== null
      ? readScenery(legacy.scenery)
      : current.scenery;
  const life =
    legacy.life !== baseline.life && legacy.life !== null
      ? readWorldLife(legacy.life)
      : current.life;
  return {
    token: JSON.stringify(legacy),
    incoming: postcards && scenery && life ? { ...current, postcards, scenery, life } : null,
  };
}

/** Caller holds the same origin-wide lock for migration, subsequent reads and writes. */
export function loadJourney(store: KeyValueStore): WorldSnapshot {
  const raw = store.getItem(WORLD_SAVE);
  let data: Journey;
  let undo: Journey | null = null;
  let notice = '';
  const legacy = readLegacy(store);
  let baseline = emptyLegacy();
  if (raw === null) {
    const postcards = readPostcards(legacy.postcards);
    const scenery = readScenery(legacy.scenery);
    const life = readWorldLife(legacy.life);
    data = { postcards: postcards ?? [], scenery: scenery ?? [], life: life ?? emptyWorldLife() };
    if (Object.values(legacy).some((v) => v !== null)) {
      if (!postcards || !scenery || !life) {
        preserve(store, JSON.stringify(legacy));
        notice = recovered;
      }
      // Old app versions cannot acquire our lock. Never delete their source keys.
      baseline = legacy;
      write(store, data, null, baseline);
    }
  } else {
    let value: unknown;
    try {
      value = new Blob([raw]).size <= MAX_JOURNEY_BYTES ? JSON.parse(raw) : undefined;
    } catch {
      value = undefined;
    }
    // A large or unrecognised envelope may belong to a newer application.
    if (
      new Blob([raw]).size > MAX_JOURNEY_BYTES ||
      (object(value) &&
        ((value.version !== 1 && value.version !== 2) ||
          (value.version === 1 && 'inventory' in value) ||
          Object.keys(value).some(
            (k) =>
              !['version', 'postcards', 'scenery', 'life', 'undo', 'legacy', 'inventory'].includes(
                k,
              ),
          )))
    ) {
      return {
        data: object(value) ? complete(value) : null,
        undo: null,
        writable: false,
        notice: unknown,
      };
    }
    if (object(value)) {
      const storedBaseline = 'legacy' in value ? legacyBaseline(value.legacy) : emptyLegacy();
      if (!storedBaseline || !uniqueKeys(raw))
        return { data: complete(value), undo: null, writable: false, notice: unknown };
      baseline = storedBaseline;
    }
    const inventory =
      object(value) && 'inventory' in value ? readInventory(value.inventory) : undefined;
    const undoInventory =
      object(value) && object(value.undo) && 'inventory' in value.undo
        ? readInventory(value.undo.inventory)
        : undefined;
    if (
      inventory === null ||
      undoInventory === null ||
      (object(value) && value.version === 2 && !inventory && !undoInventory)
    ) {
      return { data: null, undo: null, writable: false, notice: unknown };
    }
    const parts = object(value) ? sections(value) : null;
    data = {
      postcards: parts?.postcards ?? [],
      scenery: parts?.scenery ?? [],
      life: parts?.life ?? emptyWorldLife(),
      ...(inventory ? { inventory } : {}),
    };
    const hasUndo = object(value) && 'undo' in value;
    if (object(value) && object(value.undo)) undo = complete(value.undo);
    if (!parts?.postcards || !parts.scenery || !parts.life || (hasUndo && !undo)) {
      preserve(store, raw);
      write(store, data, undo, baseline);
      notice = recovered;
    }
  }
  const legacyConflict = conflict(data, baseline, readLegacy(store));
  if (legacyConflict)
    return {
      data,
      undo,
      writable: false,
      legacyConflict,
      notice: '이전 버전에서 월드 기록이 바뀌었어요. 이전 탭을 닫고 여정 메뉴에서 확인해 주세요.',
    };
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
  | { kind: 'undo'; expected: Journey; previous: Journey }
  | { kind: 'resolve-legacy'; expected: Journey; token: string; useLegacy: boolean };

export function updateJourney(store: KeyValueStore, change: JourneyChange): WorldSnapshot {
  const snapshot = loadJourney(store);
  const current = snapshot.data;
  if (change.kind === 'resolve-legacy') {
    const pending = snapshot.legacyConflict;
    const legacy = readLegacy(store);
    if (
      !current ||
      !pending ||
      pending.token !== change.token ||
      JSON.stringify(legacy) !== change.token ||
      journeyText(current) !== journeyText(change.expected) ||
      (change.useLegacy && !pending.incoming)
    )
      throw new Error('이전 기록이 다시 바뀌었어요. 최신 기록을 확인해 주세요.');
    const next = change.useLegacy && pending.incoming ? pending.incoming : current;
    // Keep the prior canonical record and the exact conflicting legacy record before choosing.
    preserve(store, JSON.stringify({ current: journeyText(current), legacy }));
    const undo = journeyText(next) === journeyText(current) ? snapshot.undo : current;
    write(store, next, undo, legacy);
    return loadJourney(store);
  }
  if (!snapshot.writable || !current) throw new Error(snapshot.notice);
  if (change.kind !== 'edit' && journeyText(current) !== journeyText(change.expected))
    throw new Error('그사이 월드 기록이 바뀌었어요. 최신 기록을 확인한 뒤 다시 선택해 주세요.');
  let next: Journey;
  if (change.kind === 'edit') next = change.apply(current);
  else if (change.kind === 'import') {
    // Old files did not contain a bag. Import their journey without deleting new discoveries.
    next = {
      ...change.incoming,
      ...(change.incoming.inventory === undefined && current.inventory
        ? { inventory: current.inventory }
        : {}),
    };
  } else {
    if (!snapshot.undo || journeyText(snapshot.undo) !== journeyText(change.previous))
      throw new Error('되돌릴 기록이 바뀌었어요.');
    next = snapshot.undo;
  }
  if (journeyText(next) === journeyText(current)) return snapshot;
  const undo = change.kind === 'import' ? current : null;
  const before = store.getItem(WORLD_SAVE);
  const value: unknown = before === null ? null : JSON.parse(before);
  const baseline =
    object(value) && 'legacy' in value ? legacyBaseline(value.legacy) : emptyLegacy();
  if (!baseline || conflict(current, baseline, readLegacy(store)))
    throw new Error('이전 기록이 다시 바뀌었어요. 최신 기록을 확인해 주세요.');
  write(store, next, undo, baseline);
  return loadJourney(store);
}

/** Read only the validated cosmetic inventory; never migrate or write from the main app. */
export function inventoryFromStored(raw: string | null): Inventory | null {
  if (!raw || raw.length > MAX_JOURNEY_BYTES) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (!object(value) || value.version !== 2 || !uniqueKeys(raw)) return null;
    return readInventory(value.inventory);
  } catch {
    return null;
  }
}

export function unavailableJourney(): WorldSnapshot {
  return {
    data: null,
    undo: null,
    notice: '월드 저장소를 열 수 없어요. 브라우저의 저장 권한을 확인해 주세요.',
    writable: false,
  };
}
