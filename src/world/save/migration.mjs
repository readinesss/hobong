/** W0-02 비파괴 복사 후보. 아직 제품에서 호출하지 않는다.
 * 기존 검증기를 주입하며 옛 키를 절대 삭제하지 않는다. 비교 후 쓰기는 원자적이지 않다.
 * 실제 전환은 구획별 복구, 탭 간 잠금 및 여정 파일 왕복 검증 뒤 별도 변경으로 한다.
 */
export const WORLD_SAVE_KEY = 'hobong.world.v1';
export const LEGACY_KEYS = Object.freeze({
  postcards: 'hobong.world-postcards.v1',
  scenery: 'hobong.world-scenery.v1',
  life: 'hobong.world-life.v1',
});
const SECTIONS = Object.keys(LEGACY_KEYS);
const MAX_LENGTH = 8192;

export function inspectWorldSave(raw, parsers) {
  if (raw === null) return { status: 'missing' };
  if (typeof raw !== 'string' || raw.length > MAX_LENGTH) return { status: 'invalid' };
  try {
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value))
      return { status: 'invalid' };
    if (Number.isSafeInteger(value.version) && value.version > 1) return { status: 'future' };
    if (value.version !== 1 || Object.keys(value).sort().join(',') !== 'life,postcards,scenery,version')
      return { status: 'invalid' };
    const postcards = parsers.postcards(JSON.stringify(value.postcards));
    const scenery = parsers.scenery(JSON.stringify(value.scenery));
    const life = parsers.life(JSON.stringify(value.life));
    if (postcards === null || scenery === null || life === null) return { status: 'invalid' };
    const data = { version: 1, postcards, scenery, life };
    // Only our canonical local-storage representation is accepted; imports need a separate parser.
    if (JSON.stringify(data) !== raw) return { status: 'invalid' };
    return { status: 'ready', data };
  } catch {
    return { status: 'invalid' };
  }
}

export function planWorldMigration(store, parsers) {
  try {
    const current = inspectWorldSave(store.getItem(WORLD_SAVE_KEY), parsers);
    if (current.status !== 'missing') return current;
    const legacy = SECTIONS.map((section) => store.getItem(LEGACY_KEYS[section]));
    if (legacy.every((raw) => raw === null)) return { status: 'missing' };
    const postcards = parsers.postcards(legacy[0]);
    const scenery = parsers.scenery(legacy[1]);
    const life = parsers.life(legacy[2]);
    if (postcards === null || scenery === null || life === null)
      return { status: 'legacy-invalid' };
    const data = { version: 1, postcards, scenery, life };
    const raw = JSON.stringify(data);
    if (inspectWorldSave(raw, parsers).status !== 'ready') return { status: 'legacy-invalid' };
    return { status: 'candidate', raw, legacy };
  } catch {
    return { status: 'unavailable' };
  }
}

export function copyWorldMigration(store, parsers) {
  const plan = planWorldMigration(store, parsers);
  if (plan.status !== 'candidate') return { status: plan.status };
  try {
    if (
      store.getItem(WORLD_SAVE_KEY) !== null ||
      SECTIONS.some((section, index) => store.getItem(LEGACY_KEYS[section]) !== plan.legacy[index])
    ) {
      return { status: 'conflict' };
    }
    store.setItem(WORLD_SAVE_KEY, plan.raw);
    if (
      store.getItem(WORLD_SAVE_KEY) !== plan.raw ||
      SECTIONS.some((section, index) => store.getItem(LEGACY_KEYS[section]) !== plan.legacy[index])
    ) {
      return { status: 'conflict' };
    }
    return { status: 'copied' };
  } catch {
    return { status: 'unavailable' };
  }
}
