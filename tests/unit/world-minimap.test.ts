import { describe, expect, it } from 'vitest';
import { WORLD_MAP } from '../../src/world/core/world.ts';
import { miniMapPaths } from '../../src/world/render/minimap.ts';

describe('batched minimap', () => {
  it('covers each original tile once with its original color', () => {
    const expected: Record<string, string> = {
      '~': '#71bed5',
      '#': '#3c6e50',
      '=': '#d5be8c',
      '+': '#d5be8c',
      '.': '#a4c885',
    };
    const actual = WORLD_MAP.map((row) => Array<string>(row.length).fill(''));
    const layers = miniMapPaths(WORLD_MAP);
    expect(layers).toHaveLength(4);
    for (const { fill, d } of layers) {
      for (const match of d.matchAll(/M(\d+) (\d+)h(\d+)v1h-(\d+)z/g)) {
        const [, left, top, width, back] = match;
        expect(width).toBe(back);
        const y = Number(top);
        const x = Number(left);
        for (let i = x; i < x + Number(width); i += 1) {
          expect(actual[y]![i]).toBe('');
          actual[y]![i] = fill;
        }
      }
    }
    expect(actual).toEqual(WORLD_MAP.map((row) => [...row].map((tile) => expected[tile])));
  });

  it('joins road and bridge tiles without changing their shared palette', () => {
    expect(miniMapPaths(['=+'])[2]).toEqual({ fill: '#d5be8c', d: 'M0 0h2v1h-2z' });
  });
});
