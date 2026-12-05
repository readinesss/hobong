import {
  loadJourney,
  updateJourney,
  type JourneyChange,
  type WorldSnapshot,
} from './journey.ts';

/** Every new tab uses the same IndexedDB transaction, even if Web Locks is available.
 * Mixing two independent lock implementations does not serialize writes. */
function withDatabaseLock(run: () => WorldSnapshot): Promise<WorldSnapshot> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('hobong.world-lock', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('lock');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const database = request.result;
      const tx = database.transaction('lock', 'readwrite');
      let result: WorldSnapshot;
      tx.objectStore('lock').get('world').onsuccess = () => {
        try {
          result = run();
        } catch (error) {
          tx.abort();
          reject(error);
        }
      };
      tx.oncomplete = () => {
        database.close();
        resolve(result);
      };
      tx.onabort = () => {
        database.close();
        reject(tx.error);
      };
    };
  });
}
export async function accessJourney(change?: JourneyChange): Promise<WorldSnapshot> {
  const run = () => (change ? updateJourney(localStorage, change) : loadJourney(localStorage));
  return withDatabaseLock(run);
}
