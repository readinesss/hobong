/** 동반자 패키지: 기존 법정 인사정보 패키지와 분리. 충돌 시 자동 덮어쓰기 금지. */
import { emptyLife, readLife, type LifeData } from '../character/life.ts';
import {
  newNest,
  PERSONALITIES,
  THEMES,
  KEEPSAKE_TRAITS,
  type NestState,
} from '../character/nest.ts';
import { mergeLineage, readHatchling, readLineage } from '../character/lineage.ts';
import { readFamilyProfiles, mergeFamilyProfiles } from '../character/family-profile.ts';
import { isPlayStyle } from '../character/play-style.ts';
import type { Prefs } from '../app/prefs.svelte.ts';
import { exceedsUtf8Limit } from './utf8-limit.ts';

export interface Companion {
  format: 'hobong-companion';
  version: 1;
  life: LifeData;
  prefs: Pick<Prefs, 'nest' | 'gameBest'>;
}

export function exportCompanion(life: LifeData, prefs: Prefs): string {
  return JSON.stringify({
    format: 'hobong-companion',
    version: 1,
    life,
    prefs: { nest: prefs.nest, gameBest: prefs.gameBest },
  } satisfies Companion);
}

function strictNest(value: unknown): NestState | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  if (
    !PERSONALITIES.some((id) => id === v.personality) ||
    typeof v.autonomous !== 'boolean' ||
    (v.followMemory !== undefined && typeof v.followMemory !== 'boolean') ||
    (v.playStyle !== undefined && !isPlayStyle(v.playStyle)) ||
    !Array.isArray(v.collection)
  )
    return null;
  const collection = v.collection;
  if (!collection.every((id) => THEMES.some((theme) => id === theme))) return null;
  const lineage = v.lineage === undefined ? undefined : readLineage(v.lineage);
  if (lineage === null) return null;
  const familyProfiles =
    v.familyProfiles === undefined
      ? undefined
      : readFamilyProfiles(v.familyProfiles, lineage ?? []);
  if (familyProfiles === null) return null;
  if (
    v.featuredChild !== undefined &&
    (typeof v.featuredChild !== 'string' || !lineage?.some((child) => child.id === v.featuredChild))
  )
    return null;
  let egg: NestState['egg'] = null;
  if (v.egg !== null) {
    if (!v.egg || typeof v.egg !== 'object') return null;
    const raw = v.egg as Record<string, unknown>;
    const theme = THEMES.find((id) => id === raw.theme);
    if (!theme || (raw.stage !== 0 && raw.stage !== 1 && raw.stage !== 2)) return null;
    const inherited = PERSONALITIES.find((id) => id === raw.inherited);
    if (raw.inherited !== undefined && !inherited) return null;
    const child = raw.child === undefined ? undefined : readHatchling(raw.child, lineage ?? []);
    if (child === null || (child && (child.theme !== theme || child.inherited !== inherited)))
      return null;
    egg = {
      theme,
      stage: raw.stage,
      ...(inherited ? { inherited } : {}),
      ...(child ? { child } : {}),
    };
  }
  const traits = v.traits;
  if (
    traits !== undefined &&
    (!Array.isArray(traits) ||
      !traits.every(
        (id) =>
          KEEPSAKE_TRAITS.some((trait) => trait === id) &&
          THEMES.some((theme) => collection.includes(theme) && String(id).startsWith(theme + ':')),
      ))
  )
    return null;
  if (
    lineage?.some(
      (child) =>
        !collection.includes(child.theme) ||
        !Array.isArray(traits) ||
        !traits.includes(`${child.theme}:${child.inherited}`),
    )
  )
    return null;
  return {
    ...(lineage ? { lineage } : {}),
    ...(familyProfiles ? { familyProfiles } : {}),
    ...(typeof v.featuredChild === 'string' ? { featuredChild: v.featuredChild } : {}),
    ...(Array.isArray(traits)
      ? { traits: KEEPSAKE_TRAITS.filter((id) => traits.includes(id)) }
      : {}),
    personality: v.personality as NestState['personality'],
    ...(isPlayStyle(v.playStyle) ? { playStyle: v.playStyle } : {}),
    ...(typeof v.followMemory === 'boolean' ? { followMemory: v.followMemory } : {}),
    autonomous: v.autonomous,
    collection: THEMES.filter((id) => collection.includes(id)),
    egg,
  };
}

export function inspectCompanion(raw: string): Companion | null {
  if (raw.length > 3_000_000 || exceedsUtf8Limit(raw, 9_000_000)) return null;
  try {
    const value = JSON.parse(raw.replace(/^\uFEFF/, '')) as Record<string, unknown>;
    if (!value || value.format !== 'hobong-companion' || value.version !== 1) return null;
    const life = readLife(JSON.stringify(value.life));
    if (!life || !value.prefs || typeof value.prefs !== 'object' || Array.isArray(value.prefs))
      return null;
    const p = value.prefs as Record<string, unknown>;
    const nest = p.nest === undefined ? undefined : strictNest(p.nest);
    if (nest === null) return null;
    const best = p.gameBest;
    if (
      best !== undefined &&
      (typeof best !== 'number' || !Number.isInteger(best) || best < 0 || best > 999_999)
    )
      return null;
    return {
      format: 'hobong-companion',
      version: 1,
      life,
      prefs: { ...(nest ? { nest } : {}), ...(typeof best === 'number' ? { gameBest: best } : {}) },
    };
  } catch {
    return null;
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** 자동 병합은 공집합/동일 기록 또는 추억·도감 합집합만 허용. 일터·배치·활성 알 충돌은 거부. */
export function mergeCompanion(
  life: LifeData,
  prefs: Prefs,
  incoming: Companion,
): Companion | null {
  const other = incoming.life;
  if (life.payroll.length && other.payroll.length && !same(life.payroll, other.payroll))
    return null;
  const pristine = same(life, emptyLife());
  const incomingEmpty = same(other, emptyLife());
  if (
    !pristine &&
    !incomingEmpty &&
    (!same(life.current, other.current) ||
      !same(life.history, other.history) ||
      life.room !== other.room ||
      !same(life.decorations, other.decorations) ||
      !same(life.placements, other.placements))
  )
    return null;
  const localNest = prefs.nest ?? newNest();
  const remoteNest = incoming.prefs.nest ?? newNest();
  if (localNest.playStyle && remoteNest.playStyle && localNest.playStyle !== remoteNest.playStyle)
    return null;
  const lineage = mergeLineage(localNest.lineage ?? [], remoteNest.lineage ?? []);
  if (!lineage) return null;
  const familyProfiles = mergeFamilyProfiles(
    localNest.familyProfiles ?? {},
    remoteNest.familyProfiles ?? {},
  );
  if (!familyProfiles) return null;
  if (
    localNest.featuredChild &&
    remoteNest.featuredChild &&
    localNest.featuredChild !== remoteNest.featuredChild
  )
    return null;
  if (localNest.egg && remoteNest.egg && !same(localNest.egg, remoteNest.egg)) return null;
  if (localNest.egg && !remoteNest.egg && remoteNest.collection.includes(localNest.egg.theme))
    return null;
  if (remoteNest.egg && !localNest.egg && localNest.collection.includes(remoteNest.egg.theme))
    return null;
  if (
    prefs.nest &&
    incoming.prefs.nest &&
    (localNest.personality !== remoteNest.personality ||
      localNest.autonomous !== remoteNest.autonomous ||
      Boolean(localNest.followMemory) !== Boolean(remoteNest.followMemory))
  )
    return null;
  const memories = new Map(life.memories.map((item) => [item.day, item]));
  for (const item of other.memories) {
    const existing = memories.get(item.day);
    if (existing && existing.action !== item.action) return null;
    memories.set(item.day, item);
  }
  const mergedLife = readLife(
    JSON.stringify({
      ...(pristine ? other : life),
      days: [...new Set([...life.days, ...other.days])].sort(),
      memories: [...memories.values()],
      payroll: life.payroll.length ? life.payroll : other.payroll,
    }),
  );
  if (!mergedLife) return null;
  const activeEgg = localNest.egg ?? remoteNest.egg;
  if (activeEgg?.child && !readHatchling(activeEgg.child, lineage)) return null;
  const nest: NestState = {
    ...(prefs.nest ? localNest : remoteNest),
    egg: activeEgg,
    ...(localNest.playStyle || remoteNest.playStyle
      ? { playStyle: localNest.playStyle ?? remoteNest.playStyle }
      : {}),
    ...(localNest.lineage || remoteNest.lineage ? { lineage } : {}),
    ...(localNest.familyProfiles || remoteNest.familyProfiles ? { familyProfiles } : {}),
    ...(localNest.featuredChild || remoteNest.featuredChild
      ? { featuredChild: localNest.featuredChild ?? remoteNest.featuredChild }
      : {}),
    ...(localNest.traits || remoteNest.traits
      ? {
          traits: KEEPSAKE_TRAITS.filter(
            (id) => localNest.traits?.includes(id) || remoteNest.traits?.includes(id),
          ),
        }
      : {}),
    collection: THEMES.filter(
      (id) => localNest.collection.includes(id) || remoteNest.collection.includes(id),
    ),
  };
  return {
    format: 'hobong-companion',
    version: 1,
    life: mergedLife,
    prefs: {
      nest,
      ...(Math.max(prefs.gameBest ?? 0, incoming.prefs.gameBest ?? 0) > 0
        ? { gameBest: Math.max(prefs.gameBest ?? 0, incoming.prefs.gameBest ?? 0) }
        : {}),
    },
  };
}
