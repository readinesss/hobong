import { describe, expect, it } from 'vitest';
import { WorldTrails } from '../../src/world/render/trails.ts';
import { createGait, stepGait } from '../../src/world/render/gait.ts';

describe('world visual trails', () => {
  it('records only completed foot plants', () => {
    const gait = createGait([
      [0, 0, 0.055],
      [0.2, 0, 0.055],
    ]);
    const trails = new WorldTrails();
    stepGait(
      gait,
      [
        [0, 0.25, 0.055],
        [0.2, 0.25, 0.055],
      ],
      0.15,
      (p) => trails.foot(p, 0, 0),
    );
    expect(trails.mesh(1).feet.length).toBe(72);
    expect(trails.mesh(18000).feet.length).toBe(0);
  });

  it('bounds cloud count, distance and lifetime', () => {
    const trails = new WorldTrails();
    for (let i = 0; i < 100; i += 1) trails.fly([i * 0.3, 2, 3], 0, i);
    expect(trails.mesh(100).clouds.length).toBe(48 * 36 * 6);
    expect(trails.mesh(5000).clouds.length).toBe(0);
    trails.clear();
    expect(trails.mesh(0).feet.length).toBe(0);
  });
});

it('supports vertical flight and shrinks puffs before expiry', () => {
  const trails = new WorldTrails();
  trails.fly([1, 2, 3], 0, 0);
  trails.fly([1, 2, 3.3], 0, 0);
  expect(trails.visible).toBe(true);
  const span = (now: number) => {
    const points = trails.mesh(now).clouds;
    const xs = [...points].filter((_, i) => i % 6 === 0);
    return Math.max(...xs) - Math.min(...xs);
  };
  expect(span(4190)).toBeLessThan(span(3000));
  expect(trails.mesh(4200).clouds.length).toBe(0);
  expect(trails.visible).toBe(false);
});

it('does not alias a caller-owned position when sampling a moving flight trail', () => {
  const trails = new WorldTrails();
  const position: [number, number, number] = [1, 2, 3];
  trails.fly(position, 0, 0);
  position[2] += 0.3;
  trails.fly(position, 0, 100);
  expect(trails.mesh(100).clouds.length).toBe(2 * 36 * 6);
});
