import type { Plugin } from 'vite';

// Only these static GLSL templates, never arbitrary JavaScript or user data.
const SHADER_FILES = [
  '/world-webgl.ts',
  '/world-shadows.ts',
  '/voxel/renderer.ts',
  '/world/render/occlusion.ts',
  '/world/render/ray-lighting.ts',
];

export function compactShader(source: string): string {
  // Directives depend on newlines. Leave any future directive-bearing shader intact.
  if (/^\s*#/m.test(source) || source.includes('/*')) return source;
  return source
    .replace(/\/\/[^\n]*/g, '')
    .replace(/\s+/g, ' ')
    .replace(/ *([,;(){}]) */g, '$1')
    .trim();
}

export function compactShaders(): Plugin {
  return {
    name: 'hobong-compact-glsl',
    enforce: 'pre',
    transform(code, id) {
      if (!SHADER_FILES.some((file) => id.endsWith(file))) return;
      return code.replace(/(const [A-Z_]+ = `)([\s\S]*?)(`)/g, (_, start, source, end) => {
        return start + compactShader(source) + end;
      });
    },
  };
}
