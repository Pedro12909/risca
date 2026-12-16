// Small device-local UI preferences, such as whether the lists shelf is
// collapsed (FR-21). They are not user data, so they live in localStorage,
// not in the database, and are never synced.

const PREFIX = 'risca:';

export function readBooleanPreference(key: string, fallback: boolean): boolean {
  try {
    const value = localStorage.getItem(PREFIX + key);
    return value === null ? fallback : value === 'true';
  } catch {
    return fallback; // storage blocked, e.g. some private modes
  }
}

export function writeBooleanPreference(key: string, value: boolean): void {
  try {
    localStorage.setItem(PREFIX + key, String(value));
  } catch {
    // Not remembered this time; nothing else depends on it.
  }
}
