/**
 * Asks the browser not to evict the app's data (NFR-21, ADR-003). Browsers
 * may say no, especially before the app is installed; it is safe to ask on
 * every start. Returns whether storage is persistent.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !('storage' in navigator)) return false;
  try {
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
