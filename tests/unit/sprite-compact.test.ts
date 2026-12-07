import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compactSpriteText } from '../../scripts/sprite-compact.ts';
import { parseSprites } from '../../src/lib/character/sprite-format.ts';

describe('build-time sprite compaction', () => {
  it('preserves every sprite pixel, frame, anchor, attachment and skin flag', () => {
    const directory = new URL('../../src/assets/sprites/', import.meta.url);
    let saved = 0;
    for (const file of readdirSync(directory).filter((name) => name.endsWith('.txt'))) {
      const source = readFileSync(new URL(file, directory), 'utf8');
      const compact = compactSpriteText(source);
      expect(parseSprites(compact, file)).toEqual(parseSprites(source, file));
      saved += Buffer.byteLength(source) - Buffer.byteLength(compact);
    }
    expect(saved).toBeGreaterThan(20000);
  });

  it('keeps malformed pixel and directive lines for the original parser to reject', () => {
    expect(compactSpriteText(' # comment\r\n @name x\r\n @unknown\r\n g.\r\n')).toBe(
      '@name x\n@unknown\ng.',
    );
  });
});
