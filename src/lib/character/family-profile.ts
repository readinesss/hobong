import { isValidYmd } from '../calc/date.ts';
import type { CareAction, Memory } from './life.ts';
import type { Hatchling } from './lineage.ts';
import { isPlayStyle, type PlayStyle } from './play-style.ts';

export const FAMILY_MEMORY_LIMIT = 365;
const ACTIONS: readonly CareAction[] = ['care', 'rest', 'learn', 'play'];
export interface FamilyProfile {
  name: string;
  style?: PlayStyle;
  memories: Memory[];
}
export type FamilyProfiles = Record<string, FamilyProfile>;

export function cleanName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const name = value.trim();
  return name.length <= 24 &&
    ![...name].some((c) => c.charCodeAt(0) < 32 || c.charCodeAt(0) === 127)
    ? name
    : null;
}

export function readFamilyProfiles(
  value: unknown,
  history: readonly Hatchling[],
): FamilyProfiles | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const entries = Object.entries(value);
  if (entries.length > history.length) return null;
  const result: FamilyProfiles = {};
  for (const [id, item] of entries) {
    if (
      !history.some((child) => child.id === id) ||
      !item ||
      typeof item !== 'object' ||
      Array.isArray(item)
    )
      return null;
    const raw = item as Record<string, unknown>;
    const name = cleanName(raw.name);
    if (
      name === null ||
      (raw.style !== undefined && !isPlayStyle(raw.style)) ||
      !Array.isArray(raw.memories)
    )
      return null;
    if (raw.memories.length > FAMILY_MEMORY_LIMIT) return null;
    const memories: Memory[] = [];
    for (const value of raw.memories) {
      if (
        !value ||
        typeof value !== 'object' ||
        !isValidYmd(value.day) ||
        !ACTIONS.includes(value.action)
      )
        return null;
      if (memories.some((item) => item.day === value.day)) return null;
      memories.push({ day: value.day, action: value.action });
    }
    result[id] = {
      name,
      ...(isPlayStyle(raw.style) ? { style: raw.style } : {}),
      memories: memories.sort((a, b) => a.day.localeCompare(b.day)),
    };
  }
  return result;
}

export function mergeFamilyProfiles(a: FamilyProfiles, b: FamilyProfiles): FamilyProfiles | null {
  const result = { ...a };
  for (const [id, incoming] of Object.entries(b)) {
    const old = result[id];
    if (!old) {
      result[id] = incoming;
      continue;
    }
    if (old.name !== incoming.name || old.style !== incoming.style) return null;
    const records = new Map(old.memories.map((item) => [item.day, item]));
    for (const item of incoming.memories) {
      if (records.has(item.day) && records.get(item.day)?.action !== item.action) return null;
      records.set(item.day, item);
    }
    if (records.size > FAMILY_MEMORY_LIMIT) return null;
    result[id] = {
      ...old,
      memories: [...records.values()].sort((x, y) => x.day.localeCompare(y.day)),
    };
  }
  return result;
}

/** Fictional learned preferences. A chosen base style remains a starting point, not a human diagnosis. */
export function familyAxes(profile: FamilyProfile, today: string) {
  const base = profile.style;
  const left = 'ESTJ';
  const right = 'INFP';
  const scores: number[] = Array.from({ length: 4 }, (_, i) =>
    !base ? 0 : base[i] === left[i] ? 3 : -3,
  );
  const memories = profile.memories.filter((item) => item.day <= today).slice(-30);
  const weights: Record<CareAction, number[]> = {
    care: [1, 0, -2, 0],
    rest: [-2, 0, 0, 1],
    learn: [-1, -2, 1, 1],
    play: [2, 1, 0, -2],
  };
  for (const item of memories)
    weights[item.action].forEach((v, i) => {
      scores[i] = (scores[i] ?? 0) + v;
    });
  const candidate = scores
    .map((v, i) => (v === 0 ? (base?.[i] ?? '?') : v > 0 ? left[i] : right[i]))
    .join('');
  return {
    scores,
    count: memories.length,
    style: (base || memories.length >= 3) && isPlayStyle(candidate) ? candidate : null,
  };
}

/** The owner's information is not used. Only explicitly recorded pet interactions change the style. */
export function mainPlayStyle(
  base: PlayStyle | undefined,
  followMemory: boolean | undefined,
  memories: Memory[],
  today: string,
): PlayStyle | undefined {
  if (!base || !followMemory) return base;
  return familyAxes({ name: '', style: base, memories }, today).style ?? base;
}
