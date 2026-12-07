import items from '../../../data/world/adventure.json';

export type GearSlot = 'pin' | 'chest';
export interface AdventureItem {
  id: string;
  name: string;
  mark: string;
  place: string;
  kind: 'gather' | 'hunt';
  desc: string;
  slot?: GearSlot;
  deco?: string;
  trail?: number[];
}
export const ADVENTURE_ITEMS: readonly AdventureItem[] = items as AdventureItem[];

export interface Inventory {
  owned: string[];
  equipped: Record<GearSlot, string | null>;
}
export const emptyInventory = (): Inventory => ({
  owned: [],
  equipped: { pin: null, chest: null },
});
export const adventureItem = (id: string) => ADVENTURE_ITEMS.find((item) => item.id === id);
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
export function readInventory(value: unknown): Inventory | null {
  if (!record(value) || Object.keys(value).sort().join(',') !== 'equipped,owned') return null;
  const owned = value.owned;
  const equipped = value.equipped;
  if (
    !Array.isArray(owned) ||
    owned.length > ADVENTURE_ITEMS.length ||
    !owned.every((id) => typeof id === 'string' && adventureItem(id)) ||
    new Set(owned).size !== owned.length ||
    !record(equipped) ||
    Object.keys(equipped).sort().join(',') !== 'chest,pin'
  )
    return null;
  const result = emptyInventory();
  result.owned = ADVENTURE_ITEMS.filter((item) => owned.includes(item.id)).map((item) => item.id);
  for (const slot of ['pin', 'chest'] as const) {
    const id = equipped[slot];
    if (id === null) continue;
    if (
      typeof id !== 'string' ||
      !owned.includes(id) ||
      adventureItem(id)?.slot !== slot
    )
      return null;
    result.equipped[slot] = id;
  }
  return result;
}

/** Unique discoveries are awarded only at their actual location and after the full hunt trail. */
export function discover(
  inventory: Inventory,
  id: string,
  place: string,
  trace: readonly number[] = [],
): Inventory {
  const item = adventureItem(id);
  if (!item || item.place !== place || inventory.owned.includes(id)) return inventory;
  const expected = item.trail ?? [];
  if (trace.length !== expected.length || expected.some((cell, i) => cell !== trace[i]))
    return inventory;
  return {
    ...inventory,
    owned: ADVENTURE_ITEMS.filter((entry) => entry.id === id || inventory.owned.includes(entry.id))
      .map((entry) => entry.id),
  };
}
export function equip(inventory: Inventory, slot: GearSlot, id: string | null): Inventory {
  if (id !== null && (!inventory.owned.includes(id) || adventureItem(id)?.slot !== slot))
    return inventory;
  if (inventory.equipped[slot] === id) return inventory;
  return { ...inventory, equipped: { ...inventory.equipped, [slot]: id } };
}
