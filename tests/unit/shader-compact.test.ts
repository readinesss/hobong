import { describe, expect, it } from 'vitest';
import { OCCLUSION_GLSL } from '../../src/world/render/occlusion.ts';
import { RAY_GLSL } from '../../src/world/render/ray-lighting.ts';
import { compactShader } from '../../scripts/shader-compact.ts';

describe('build-time shader compaction', () => {
  it('keeps token boundaries and interpolations while removing comments', () => {
    const shader = 'float x = 1.0; // note\n${LIGHT_CLIP}\nvoid main() { x = x + +1.0; }';
    expect(compactShader(shader)).toBe('float x = 1.0;${LIGHT_CLIP}void main(){x = x + +1.0;}');
  });

  it('compacts real ray and occlusion fragments without changing their tokens', () => {
    const tokens = (shader: string) =>
      shader.replace(/\/\/[^\n]*/g, '').match(/[\w.]+|[^\s]/g);
    for (const shader of [OCCLUSION_GLSL, RAY_GLSL]) {
      expect(tokens(compactShader(shader))).toEqual(tokens(shader));
      expect(compactShader(shader)).toContain('float');
    }
  });

  it('preserves directive and block comment syntax verbatim', () => {
    const directive = '#define LIMIT 3\nvoid main() {}';
    const comment = 'float /* type */ x;';
    expect(compactShader(directive)).toBe(directive);
    expect(compactShader(comment)).toBe(comment);
  });
});
