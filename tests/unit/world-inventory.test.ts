import { describe, expect, it } from 'vitest';
import {
  ADVENTURE_ITEMS,
  discover,
  emptyInventory,
  equip,
  readInventory,
} from '../../src/world/core/inventory.ts';
import { WORLD_PLACES } from '../../src/world/content/index.ts';
import { withAdventureEquipment } from '../../src/world/appearance/adventure-look.ts';
import { characterRules as C } from '../../src/lib/character/rules.ts';
import { resolveLook } from '../../src/lib/character/look.ts';
import { DEFAULT_LOOK } from '../../src/lib/store/defaults.ts';
import { rigProps } from '../../src/lib/game/world-rig-props.ts';
import { memoryStore } from '../../src/lib/store/storage.ts';
import {
  inventoryFromStored,
  journeyText,
  loadJourney,
  parseJourney,
  updateJourney,
  WORLD_SAVE,
} from '../../src/world/save/journey.ts';

describe('adventure collection and equipment', () => {
  it('validates catalog locations, decoration assets and hunt trails', () => {
    expect(new Set(ADVENTURE_ITEMS.map((i) => i.id)).size).toBe(ADVENTURE_ITEMS.length);
    for (const item of ADVENTURE_ITEMS) {
      expect(WORLD_PLACES.some((p) => p.id === item.place)).toBe(true);
      if (item.slot) {
        expect(C.custom.decos.some((d) => d.slot === item.slot && d.id === item.deco)).toBe(true);
      }
      if (item.kind === 'hunt') {
        expect(item.trail).toHaveLength(3);
        expect(item.trail?.every((n) => Number.isInteger(n) && n >= 0 && n < 9)).toBe(true);
      } else expect(item.trail).toBeUndefined();
    }
  });

  it('requires the location and complete hunt, and never awards duplicates', () => {
    const initial = emptyInventory();
    expect(discover(initial, 'nest-ribbon', 'garden')).toBe(initial);
    expect(discover(initial, 'shore-star', 'shore', [1, 5])).toBe(initial);
    expect(discover(initial, 'shore-star', 'shore', [1, 4, 7])).toBe(initial);
    const found = discover(initial, 'shore-star', 'shore', [1, 5, 7]);
    expect(found.owned).toEqual(['shore-star']);
    expect(discover(found, 'shore-star', 'shore', [1, 5, 7])).toBe(found);
    expect(equip(initial, 'pin', 'shore-star')).toBe(initial);
    expect(equip(found, 'chest', 'shore-star')).toBe(found);
    expect(initial.owned).toEqual([]);
    expect(readInventory({ ...found, equipped: { pin: 'garden-flower', chest: null } })).toBeNull();
  });

  it('overlays earned slots on the real pixel and 3D parts and restores the base look', () => {
    const base = resolveLook(C, 'bird', 1, 'off', {
      ...DEFAULT_LOOK,
      deco: { pin: 'leaf', chest: null, cheek: false },
    });
    let bag = discover(emptyInventory(), 'nest-ribbon', 'home');
    bag = discover(bag, 'lake-heart', 'lake', [4, 2, 6]);
    bag = equip(equip(bag, 'pin', 'nest-ribbon'), 'chest', 'lake-heart');
    const dressed = withAdventureEquipment(base, bag, C);
    expect(base.custom.pin?.id).toBe('leaf');
    expect(dressed.custom.pin?.id).toBe('ribbon');
    expect(dressed.custom.chest?.id).toBe('heart');
    expect(dressed.parts.some((p) => p.sprite === 'deco-pin-ribbon')).toBe(true);
    expect(dressed.parts.some((p) => p.sprite === 'deco-pin-leaf')).toBe(false);
    expect(rigProps(dressed, C.palette).some((p) => p.sprite === 'deco-badge-heart')).toBe(true);
    const removed = equip(equip(bag, 'pin', null), 'chest', null);
    expect(withAdventureEquipment(base, removed, C)).toBe(base);
  });

  it('round trips v2, preserves a bag on v1 imports and rejects stale edits', () => {
    const store = memoryStore();
    const old = loadJourney(store).data!;
    const inventory = equip(
      discover(emptyInventory(), 'nest-ribbon', 'home'),
      'pin',
      'nest-ribbon',
    );
    const fresh = updateJourney(store, {
      kind: 'edit',
      apply: (current) => ({ ...current, inventory }),
    }).data!;
    expect(JSON.parse(store.getItem(WORLD_SAVE)!).version).toBe(2);
    expect(inventoryFromStored(store.getItem(WORLD_SAVE))).toEqual(inventory);
    expect(parseJourney(journeyText(fresh))).toEqual(fresh);
    expect(parseJourney(journeyText(old))).toEqual(old);
    expect(() => updateJourney(store, { kind: 'import', expected: old, incoming: old })).toThrow();
    const imported = updateJourney(store, {
      kind: 'import',
      expected: fresh,
      incoming: { ...old, postcards: ['home'] },
    });
    expect(imported.data?.inventory).toEqual(inventory);
    expect(imported.undo).toEqual(fresh);
    expect(loadJourney(store).data?.postcards).toEqual(['home']);
  });

  it('keeps invalid or unsupported inventory raw and read-only', () => {
    const store = memoryStore();
    const old = loadJourney(store).data!;
    const raw = JSON.stringify({ version: 2, ...old, inventory: { owned: ['future'] } });
    store.setItem(WORLD_SAVE, raw);
    expect(loadJourney(store).writable).toBe(false);
    expect(inventoryFromStored(raw)).toBeNull();
    expect(() => updateJourney(store, { kind: 'edit', apply: () => old })).toThrow();
    expect(store.getItem(WORLD_SAVE)).toBe(raw);
  });
});
