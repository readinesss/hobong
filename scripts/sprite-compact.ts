import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';

/** Keep exactly the lines consumed by parseSprites; source artwork stays readable. */
export function compactSpriteText(source: string): string {
  return source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#'))
    .join('\n');
}

export function compactSprites(): Plugin {
  return {
    name: 'hobong-compact-sprites',
    enforce: 'pre',
    load(id) {
      // Only bundled static sprite assets, never arbitrary imported text.
      const path = id.replace(/\\/g, '/');
      if (!/\/src\/assets\/sprites\/[^/]+\.txt\?raw$/.test(path)) return;
      const source = readFileSync(path.slice(0, -4), 'utf8');
      return 'export default ' + JSON.stringify(compactSpriteText(source));
    },
  };
}
