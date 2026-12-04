/** Local-only personal scores. Separate from HR records and the legacy catch best. */
export const RECORD_KEY = 'hobong.game-records.v1';
export const GAME_IDS = ['catch', 'memory', 'sorting'] as const;
export type GameId = (typeof GAME_IDS)[number];
export type Scores = Record<GameId, number[]>;
export function readScores(raw: string | null): Scores {
  const out: Scores = { catch: [], memory: [], sorting: [] };
  try {
    const value = JSON.parse(raw ?? '{}');
    for (const id of GAME_IDS) {
      const values = value?.[id];
      if (Array.isArray(values))
        out[id] = values
          .filter(
            (n: unknown): n is number =>
              typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= 999999,
          )
          .sort((a: number, b: number) => b - a)
          .slice(0, 5);
    }
  } catch {
    /* damaged convenience records are ignored */
  }
  return out;
}
export function addScore(scores: Scores, id: GameId, score: number): Scores {
  if (!Number.isSafeInteger(score) || score < 0 || score > 999999) return scores;
  return { ...scores, [id]: [...scores[id], score].sort((a, b) => b - a).slice(0, 5) };
}
export function loadScores(): Scores {
  try {
    return readScores(localStorage.getItem(RECORD_KEY));
  } catch {
    return readScores(null);
  }
}
export function saveScore(id: GameId, score: number) {
  const before = loadScores();
  const next = addScore(before, id, score);
  try {
    localStorage.setItem(RECORD_KEY, JSON.stringify(next));
    return { scores: next, saved: true, previous: before[id][0] ?? null };
  } catch {
    return { scores: before, saved: false, previous: before[id][0] ?? null };
  }
}
