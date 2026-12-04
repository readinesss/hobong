/** Exact local-storage recovery archive. Restore only into empty or identical slots.
 * Journal-free resumable writes: no existing differing value is intentionally replaced.
 * Not an atomic multi-key transaction; source file remains the recovery record.
 */
import type { KeyValueStore } from './storage.ts';

export const ARCHIVE_KEYS = [
  'hobong.undo',
  'hobong.corrupt',
  'hobong.corrupt.2',
  'hobong.home-layout.v1',
  'hobong.prefs',
  'hobong.life.v1',
  'hobong.data',
] as const;
export type ArchiveKey = (typeof ARCHIVE_KEYS)[number];
export const ARCHIVE_MAX = 12 * 1024 * 1024;
export interface RecoveryArchive {
  format: 'hobong-recovery';
  version: 1;
  slots: Record<ArchiveKey, string | null>;
}

export function captureArchive(store: KeyValueStore): RecoveryArchive {
  const slots = Object.fromEntries(
    ARCHIVE_KEYS.map((key) => [key, store.getItem(key)]),
  ) as RecoveryArchive['slots'];
  return { format: 'hobong-recovery', version: 1, slots };
}

export function inspectArchive(raw: string): RecoveryArchive | null {
  if (raw.length > ARCHIVE_MAX) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    if (
      !v ||
      v.format !== 'hobong-recovery' ||
      v.version !== 1 ||
      !v.slots ||
      typeof v.slots !== 'object' ||
      Array.isArray(v.slots)
    )
      return null;
    const slots = v.slots as Record<string, unknown>;
    if (
      Object.keys(slots).length !== ARCHIVE_KEYS.length ||
      !ARCHIVE_KEYS.every((key) => slots[key] === null || typeof slots[key] === 'string')
    )
      return null;
    return { format: 'hobong-recovery', version: 1, slots: slots as RecoveryArchive['slots'] };
  } catch {
    return null;
  }
}

/** No deletion. Preflight all keys, recheck each key immediately before writing.
 * On failure, keep successfully copied slots and retry from same file.
 * HR data is copied last. Caller validates the known live formats before any write.
 */
export function restoreEmptySlots(
  store: KeyValueStore,
  archive: RecoveryArchive,
): 'restored' | 'conflict' | 'partial' {
  try {
    for (const key of ARCHIVE_KEYS) {
      const value = store.getItem(key);
      if (value !== null && value !== archive.slots[key]) return 'conflict';
    }
    for (const key of ARCHIVE_KEYS) {
      const wanted = archive.slots[key];
      const current = store.getItem(key);
      if (current === wanted) continue;
      if (current !== null || wanted === null) return 'partial';
      store.setItem(key, wanted);
      if (store.getItem(key) !== wanted) return 'partial';
    }
    return ARCHIVE_KEYS.every((key) => store.getItem(key) === archive.slots[key])
      ? 'restored'
      : 'partial';
  } catch {
    return 'partial';
  }
}
