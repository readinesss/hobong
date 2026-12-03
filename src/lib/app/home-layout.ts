export const DEFAULT_HOME_ORDER = [
  'status',
  'today',
  'growth',
  'wallet',
  'career',
  'lifetime',
  'leave',
  'upcoming',
] as const;

export type HomePanel = (typeof DEFAULT_HOME_ORDER)[number];

/** 화면 배치만 저장한다. 개인 인사 기록이나 백업 형식에는 영향이 없다. */
export function loadHomeOrder(raw: string | null): HomePanel[] {
  try {
    const value: unknown = raw && JSON.parse(raw);
    if (
      Array.isArray(value) &&
      value.length === DEFAULT_HOME_ORDER.length &&
      new Set(value).size === value.length &&
      value.every((id) => DEFAULT_HOME_ORDER.includes(id))
    ) {
      return value as HomePanel[];
    }
  } catch {
    // 손상되었거나 저장소가 막힌 경우는 기본 배치.
  }
  return [...DEFAULT_HOME_ORDER];
}

export function swapHomePanels(
  order: readonly HomePanel[],
  from: number,
  to: number,
): HomePanel[] {
  const result = [...order];
  if (!Number.isInteger(from) || !Number.isInteger(to) || !result[from] || !result[to])
    return result;
  const a = result[from];
  result[from] = result[to];
  result[to] = a;
  return result;
}
