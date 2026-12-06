import { describe, expect, it } from 'vitest';
import { createClimbInput, createDirectionInput } from '../../src/world/core/input.ts';

describe('world physical input ownership', () => {
  it('retains the direction while either keyboard alias is held', () => {
    const input = createDirectionInput();
    input.press('key:ArrowRight', 'right');
    input.press('key:KeyD', 'right');
    input.release('key:KeyD');
    expect(input.directions()).toEqual(['right']);
    input.release('key:ArrowRight');
    expect(input.directions()).toEqual([]);
  });

  it('releasing a pointer does not cancel a held keyboard direction', () => {
    const input = createDirectionInput();
    input.press('key:KeyW', 'up');
    input.press('pointer:1', 'up');
    input.press('pointer:2', 'left');
    input.release('pointer:1');
    expect(input.directions()).toEqual(['up', 'left']);
    input.clearKeys();
    expect(input.directions()).toEqual(['left']);
    input.clear();
    expect(input.directions()).toEqual([]);
  });

  it('ignores duplicate presses and late releases after cancellation', () => {
    const input = createDirectionInput();
    input.press('pointer:1', 'right');
    input.press('pointer:1', 'right');
    expect(input.directions()).toEqual(['right']);
    input.clear();
    input.release('pointer:1');
    expect(input.directions()).toEqual([]);
  });
});

describe('world vertical input ownership', () => {
  it('opposed controls cancel and each source owns its release', () => {
    const input = createClimbInput();
    input.press('key:KeyR', 1);
    input.press('pointer:1', 1);
    input.press('pointer:2', -1);
    expect(input.value()).toBe(0);
    input.release('pointer:2');
    expect(input.value()).toBe(1);
    input.clearKeys();
    expect(input.value()).toBe(1);
    input.release('pointer:1');
    expect(input.value()).toBe(0);
    input.press('key:KeyV', -1);
    input.clear();
    expect(input.value()).toBe(0);
  });
});
