import type { EggTheme, Personality } from './nest.ts';

export const LINEAGE_LIMIT = 100;
export interface LineageMark {
  id: string;
  parent: string | null;
  generation: number;
  bodyTheme: EggTheme;
}
export interface Hatchling extends LineageMark {
  theme: EggTheme;
  inherited: Personality;
}

const isTheme = (value: unknown): value is EggTheme =>
  value === 'sun' || value === 'leaf' || value === 'star';
const isPersonality = (value: unknown): value is Personality =>
  value === 'calm' || value === 'lively' || value === 'curious';

export function nextHatchling(
  history: readonly Hatchling[],
  id: unknown,
  parent: unknown,
  theme: EggTheme,
  inherited: Personality,
): Hatchling | null {
  if (history.length >= LINEAGE_LIMIT || typeof id !== 'string' || !/^[0-9a-f]{32}$/.test(id))
    return null;
  if (history.some((child) => child.id === id)) return null;
  const ancestor = history.find((child) => child.id === parent);
  if (parent !== null && !ancestor) return null;
  return {
    id,
    parent: ancestor?.id ?? null,
    generation: (ancestor?.generation ?? 0) + 1,
    bodyTheme: ancestor?.bodyTheme ?? theme,
    theme,
    inherited: ancestor?.inherited ?? inherited,
  };
}

export function readHatchling(value: unknown, history: readonly Hatchling[]): Hatchling | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  if (!isTheme(raw.theme) || !isPersonality(raw.inherited)) return null;
  const expected = nextHatchling(history, raw.id, raw.parent, raw.theme, raw.inherited);
  if (
    !expected ||
    expected.generation !== raw.generation ||
    expected.bodyTheme !== raw.bodyTheme ||
    expected.inherited !== raw.inherited
  )
    return null;
  return expected;
}

export function readLineage(value: unknown): Hatchling[] | null {
  if (!Array.isArray(value) || value.length > LINEAGE_LIMIT) return null;
  const history: Hatchling[] = [];
  for (const item of value) {
    const record = readHatchling(item, history);
    if (!record) return null;
    history.push(record);
  }
  return history;
}

/** Divergent histories are not silently reconciled. Only an identical prefix may be extended. */
export function mergeLineage(a: Hatchling[], b: Hatchling[]): Hatchling[] | null {
  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  return shorter.every((item, index) => JSON.stringify(item) === JSON.stringify(longer[index]))
    ? longer
    : null;
}

export function hatchlingColors(theme: EggTheme, personality: Personality) {
  const bodies = { sun: 'sunny', leaf: 'sprout', star: 'sky' } as const;
  const crests = { calm: 'white', lively: 'red', curious: 'purple' } as const;
  return { body: bodies[theme], crest: crests[personality] };
}
