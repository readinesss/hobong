import { WORLD_SAVE, inventoryFromStored } from '../../world/save/journey.ts';
import type { Inventory } from '../../world/core/inventory.ts';

class WorldEquipment {
  value = $state.raw<Inventory | null>(null);

  refresh() {
    try {
      this.value = inventoryFromStored(localStorage.getItem(WORLD_SAVE));
    } catch {
      this.value = null;
    }
  }

  start() {
    const refresh = () => this.refresh();
    const storage = (event: StorageEvent) => {
      if (event.key === WORLD_SAVE || event.key === null) refresh();
    };
    refresh();
    window.addEventListener('storage', storage);
    window.addEventListener('focus', refresh);
    window.addEventListener('hobong:world-change', refresh);
    return () => {
      window.removeEventListener('storage', storage);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('hobong:world-change', refresh);
    };
  }
}
export const worldEquipment = new WorldEquipment();
