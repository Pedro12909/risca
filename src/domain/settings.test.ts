import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, type Setting } from './records';
import { isSettingKey, isSettingValue, parseSettingKey, resolveSettings } from './settings';
import { TEST_DEVICE, testHlc } from './testing/fixtures';

function stored(id: Setting['id'], value: unknown): Setting {
  // A deliberately unchecked record, as if read from old or corrupted data.
  return { id, value, updatedAt: testHlc(), deviceId: TEST_DEVICE } as Setting;
}

describe('resolveSettings', () => {
  it('uses the defaults when nothing is stored', () => {
    expect(resolveSettings([])).toEqual(DEFAULT_SETTINGS);
  });

  it('uses stored values over defaults', () => {
    expect(
      resolveSettings([stored('theme', 'dark'), stored('rolloverPosition', 'bottom')]),
    ).toEqual({ ...DEFAULT_SETTINGS, theme: 'dark', rolloverPosition: 'bottom' });
  });

  it('reads a number of days shown, and ignores one out of range (FR-76)', () => {
    expect(resolveSettings([stored('daysShown', 7)]).daysShown).toBe(7);
    expect(resolveSettings([stored('daysShown', 8)]).daysShown).toBe(DEFAULT_SETTINGS.daysShown);
    expect(resolveSettings([stored('daysShown', '7')]).daysShown).toBe(DEFAULT_SETTINGS.daysShown);
  });

  it('ignores a stored value the setting does not allow', () => {
    expect(resolveSettings([stored('theme', 'purple')])).toEqual(DEFAULT_SETTINGS);
  });
});

describe('setting checks', () => {
  it('knows the setting keys', () => {
    expect(isSettingKey('theme')).toBe(true);
    expect(isSettingKey('fontSize')).toBe(false);
    expect(isSettingKey('toString')).toBe(false);
    expect(parseSettingKey('monthEnd')).toBe('monthEnd');
    expect(() => parseSettingKey('nope')).toThrow(RangeError);
  });

  it('knows the values each setting allows', () => {
    expect(isSettingValue('completedPosition', 'sink')).toBe(true);
    expect(isSettingValue('completedPosition', 'top')).toBe(false);
  });
});
