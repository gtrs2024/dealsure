// Keeps uploaded screenshots for the backend. They are too large for localStorage, so they go in the browser's own database.
interface StoredImage {
  campaignId: string;
  image: string;
}

const STORE = 'images';

const result = <T>(request: IDBRequest<T>) => new Promise<T>((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(new Error('The image could not be saved in this browser.'));
});

async function images(mode: IDBTransactionMode) {
  const request = indexedDB.open('dealsure-images', 1);
  request.onupgradeneeded = () => request.result.createObjectStore(STORE);
  const database = await result(request);
  const transaction = database.transaction(STORE, mode);
  // Closed once this piece of work is done, so other tabs are never held up.
  transaction.oncomplete = transaction.onabort = () => database.close();
  return transaction.objectStore(STORE);
}

export const saveImage = async (id: string, stored: StoredImage) => void (await result((await images('readwrite')).put(stored, id)));

/** Returns an image only when it belongs to this campaign. */
export async function findImage(id: string, campaignId: string) {
  const stored: StoredImage | undefined = await result((await images('readonly')).get(id));
  return stored?.campaignId === campaignId ? stored.image : undefined;
}

/** Deletes a campaign's images that were replaced before the work was submitted. */
export async function deleteUnused(campaignId: string, used: string[]) {
  const store = await images('readwrite');
  const request = store.openCursor();
  request.onsuccess = () => {
    const cursor = request.result;
    if (!cursor) return;
    if ((cursor.value as StoredImage).campaignId === campaignId && !used.includes(String(cursor.key))) cursor.delete();
    cursor.continue();
  };
}
