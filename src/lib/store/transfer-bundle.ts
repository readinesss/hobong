/** Transport only: extract original sections; never write storage or bypass individual import validation. */
import { inspectCompanion } from './companion.ts';
import { exceedsUtf8Limit } from './utf8-limit.ts';
import { parseJourney } from '../../world/save/journey.ts';
import { MAX_BACKUP_BYTES } from './backup.ts';

export interface TransferSections {
  personnel?: string;
  companion: string;
  journey: string;
}
const MAX_BUNDLE_BYTES = 24_000_000;

function validPersonnel(raw: unknown): raw is string {
  if (typeof raw !== 'string' || raw.length > MAX_BACKUP_BYTES) return false;
  try {
    const value = JSON.parse(raw);
    // This is not a personnel validation; the existing importer must validate the extracted file.
    return value?.app === 'hobong' && Number.isInteger(value.schemaVersion) && value.schemaVersion > 0;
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
      Object.keys(value).some((key) => !['format', 'version', 'personnel', 'companion', 'journey'].includes(key)) ||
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
