import { DEFAULT_SETTINGS, type Setting, type SettingKey, type SettingValues } from './records';

/** The values each setting allows, in the order a settings screen shows them. */
export const SETTING_OPTIONS: { readonly [K in SettingKey]: readonly SettingValues[K][] } = {
  theme: ['system', 'light', 'dark'],
  daysShown: [1, 2, 3, 4, 5, 6, 7],
  rolloverPosition: ['top', 'bottom'],
  completedPosition: ['stay', 'sink'],
  missedRecurring: ['rollOver', 'skip'],
  monthEnd: ['lastDay', 'firstOfNext'],
};

/** True if `value` names a setting. */
export function isSettingKey(value: unknown): value is SettingKey {
  return typeof value === 'string' && Object.hasOwn(SETTING_OPTIONS, value);
}

/** Checks a setting key. Throws if it is not one. */
export function parseSettingKey(value: string): SettingKey {
  if (!isSettingKey(value)) {
    throw new RangeError(`Not a setting: ${JSON.stringify(value)}`);
  }
  return value;
}

/** True if `value` is one of the values setting `key` allows. */
export function isSettingValue<K extends SettingKey>(
  key: K,
  value: unknown,
): value is SettingValues[K] {
  return (SETTING_OPTIONS[key] as readonly unknown[]).includes(value);
}

/**
 * Every setting's current value: the stored one if the user changed it and it
 * is still a valid value, otherwise the default. Deleted settings are
 * expected to be filtered out already (the repository does).
 */
export function resolveSettings(stored: readonly Setting[]): SettingValues {
  const byKey = new Map(stored.map((setting) => [setting.id, setting.value]));
  function valueOf<K extends SettingKey>(key: K): SettingValues[K] {
    const value = byKey.get(key);
    return isSettingValue(key, value) ? value : DEFAULT_SETTINGS[key];
  }
  return {
    theme: valueOf('theme'),
    daysShown: valueOf('daysShown'),
    rolloverPosition: valueOf('rolloverPosition'),
    completedPosition: valueOf('completedPosition'),
    missedRecurring: valueOf('missedRecurring'),
    monthEnd: valueOf('monthEnd'),
  };
}
