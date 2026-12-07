import { describe, expect, it } from 'vitest';
import { communitySubmission, readCommunity } from '../../src/world/geo/community.ts';
import { emptyWorldLife } from '../../src/lib/game/world-life.ts';
describe('community release', () => {
  it('selects only game achievements and selected region', () => {
    const journey = { postcards: ['home'], scenery: [], life: emptyWorldLife() };
    expect(communitySubmission('jeju', journey)).toEqual({
      format: 'hobong-community-v1',
      region: 'jeju',
      achievements: ['first-postcard'],
    });
  });
  it('suppresses rare and malformed public counts', () => {
    const row = { region: 'jeju', achievement: 'first-postcard', count: 3 };
    expect(readCommunity([row])).toEqual([row]);
    expect(readCommunity([{ ...row, count: 2 }])).toEqual([]);
    expect(readCommunity([{ ...row, player: 'hidden' }])).toEqual([]);
    expect(readCommunity([row, row])).toEqual([]);
  });
});
