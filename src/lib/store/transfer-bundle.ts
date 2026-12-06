/** Transport only: extract original sections; never write storage or bypass individual import validation. */
import { inspectCompanion } from './companion.ts';
import { exceedsUtf8Limit } from './utf8-limit.ts';
import { parseJourney } from '../../world/save/journey.ts';
import { MAX_BACKUP_BYTES } from './backup.ts';
import { decryptBackup, encryptBackup } from './crypto.ts';

export interface TransferSections {
  personnel?: string;
  companion: string;
  journey: string;
}
const MAX_BUNDLE_BYTES = 24_000_000;

/**
 * JSON.parse keeps only the last duplicate key. Never choose a backup section that way.
 * The envelope has only scalar fields; escaped section contents are skipped as strings.
 * Call only after JSON.parse succeeds. Walk once without copying the section strings.
 */
function uniqueEnvelopeKeys(raw: string): boolean {
  const keys = new Set<string>();
  for (let i = 0; i < raw.length; i += 1) {
    if (raw[i] !== '"') continue;
    const start = i;
    i += 1;
    while (i < raw.length && raw[i] !== '"') {
      i += raw[i] === '\\' ? 2 : 1;
    }
    let next = i + 1;
    while (/\s/.test(raw[next] ?? '')) next += 1;
    if (raw[next] !== ':') continue;
    const key: string = JSON.parse(raw.slice(start, i + 1));
    if (keys.has(key)) return false;
    keys.add(key);
  }
  return true;
}

function validPersonnel(raw: unknown): raw is string {
  if (typeof raw !== 'string' || raw.length > MAX_BACKUP_BYTES) return false;
  try {
    const value = JSON.parse(raw.replace(/^\uFEFF/, ''));
    // This is not a personnel validation; the existing importer must validate the extracted file.
    return (
      value?.app === 'hobong' && Number.isInteger(value.schemaVersion) && value.schemaVersion > 0
    );
  } catch {
    return false;
  }
}
export function inspectTransferBundle(raw: string): TransferSections | null {
  if (exceedsUtf8Limit(raw, MAX_BUNDLE_BYTES)) return null;
  try {
    const value = JSON.parse(raw.replace(/^\uFEFF/, ''));
    if (
      !value ||
      value.format !== 'hobong-transfer' ||
      value.version !== 1 ||
      !uniqueEnvelopeKeys(raw) ||
      Object.keys(value).some(
        (key) => !['format', 'version', 'personnel', 'companion', 'journey'].includes(key),
      ) ||
      ('personnel' in value && !validPersonnel(value.personnel)) ||
      typeof value.companion !== 'string' ||
      !inspectCompanion(value.companion) ||
      typeof value.journey !== 'string' ||
      !parseJourney(value.journey)
    )
      return null;
    return {
      ...('personnel' in value ? { personnel: value.personnel } : {}),
      companion: value.companion,
      journey: value.journey,
    };
  } catch {
    return null;
  }
}
export function createTransferBundle(sections: TransferSections): string | null {
  const raw = JSON.stringify({ format: 'hobong-transfer', version: 1, ...sections });
  return inspectTransferBundle(raw) ? raw : null;
}

/** Distinct envelope; existing personnel encryption remains unchanged. */
export async function lockTransferBundle(raw: string, password: string): Promise<string | null> {
  if (!inspectTransferBundle(raw) || raw.length > MAX_BACKUP_BYTES) return null;
  const locked = await encryptBackup(raw, password);
  return locked.ok
    ? JSON.stringify({ format: 'hobong-transfer-locked', version: 1, encrypted: locked.text })
    : null;
}

export async function openTransferBundle(
  raw: string,
  password: string,
): Promise<TransferSections | null> {
  if (exceedsUtf8Limit(raw, MAX_BUNDLE_BYTES)) return null;
  const plain = inspectTransferBundle(raw);
  if (plain) return plain;
  try {
    const value = JSON.parse(raw.replace(/^\uFEFF/, ''));
    if (
      !value ||
      value.format !== 'hobong-transfer-locked' ||
      value.version !== 1 ||
      Object.keys(value).sort().join(',') !== 'encrypted,format,version' ||
      typeof value.encrypted !== 'string' ||
      !uniqueEnvelopeKeys(raw)
    )
      return null;
    const opened = await decryptBackup(value.encrypted, password);
    return opened.ok ? inspectTransferBundle(opened.plain) : null;
  } catch {
    return null;
  }
}
