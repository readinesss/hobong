import {
  loadJourney,
  updateJourney,
  WORLD_SAVE,
  type JourneyChange,
  type WorldSnapshot,
} from './journey.ts';

/** Older/insecure contexts may have IndexedDB transactions but no Web Locks. The database
 * only serializes the synchronous localStorage operation; it contains no game records. */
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
  if (navigator.locks) return navigator.locks.request(WORLD_SAVE, run);
  return withDatabaseLock(run);
}
