import type { Look, CharacterRules } from '../../lib/character/look.ts';
import { chainRemap } from '../../lib/character/regions.ts';
import { adventureItem, type Inventory } from '../core/inventory.ts';

/** An equipped adventure item overrides only its cosmetic slot, not the saved base look. */
export function withAdventureEquipment(
  look: Look,
  inventory: Inventory | null | undefined,
  rules: CharacterRules,
): Look {
  if (!inventory) return look;
  let parts = look.parts;
  let custom = look.custom;
  for (const slot of ['pin', 'chest'] as const) {
    const id = inventory.equipped[slot];
    const item = id && inventory.owned.includes(id) ? adventureItem(id) : undefined;
    const deco = rules.custom.decos.find((d) => d.slot === slot && d.id === item?.deco);
    if (!item || item.slot !== slot || !deco) continue;
    const sprites = new Set(rules.custom.decos.filter((d) => d.slot === slot).map((d) => d.sprite));
    parts = parts.filter((part) => !sprites.has(part.sprite));
    custom = { ...custom, [slot]: deco };
    const hidden = rules.custom.hide[slot].some((key) => rules.moods[look.mood].hide.includes(key));
    if (!hidden) {
      const fix = custom.body.decoRemap?.[deco.sprite];
      parts.push({ sprite: deco.sprite, remap: chainRemap(undefined, fix) });
    }
  }
  return custom === look.custom ? look : { ...look, parts, custom };
}
