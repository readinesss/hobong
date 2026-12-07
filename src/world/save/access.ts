import { loadJourney, updateJourney, type JourneyChange, type WorldSnapshot } from './journey.ts';

/** Every new tab uses the same IndexedDB transaction, even if Web Locks is available.
 * Mixing two independent lock implementations does not serialize writes. */
function withDatabaseLock(run: () => WorldSnapshot): Promise<WorldSnapshot> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('hobong.world-lock', 1);
    let blocked = false;
    request.onupgradeneeded = () => request.result.createObjectStore('lock');
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      blocked = true;
      reject(new Error('다른 탭이 월드 저장소를 사용 중이에요. 닫은 뒤 다시 시도해 주세요.'));
    };
    request.onsuccess = () => {
      const database = request.result;
      if (blocked) {
        database.close();
        return;
      }
      try {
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
      } catch (error) {
        database.close();
        reject(error);
      }
    };
  });
}
// Keep requests from this document in invocation order, including refreshes on focus.
let tail: Promise<unknown> = Promise.resolve();

export function accessJourney(change?: JourneyChange): Promise<WorldSnapshot> {
  const run = () => (change ? updateJourney(localStorage, change) : loadJourney(localStorage));
  const result = tail.then(() => withDatabaseLock(run));
  tail = result.catch(() => undefined);
  if (change) {
    void result.then(
      () => window.dispatchEvent(new Event('hobong:world-change')),
      () => undefined,
    );
  }
  return result;
}
