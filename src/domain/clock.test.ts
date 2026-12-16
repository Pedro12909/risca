import { describe, expect, it } from 'vitest';
import { fixedClock, systemClock, today, type Clock } from './clock';
import { isLocalDate } from './localDate';
import { Temporal } from './temporal';

describe('today', () => {
  it('is the local date in the clock’s time zone', () => {
    expect(today(fixedClock('2026-12-16T10:30:00Z', 'Europe/Lisbon'))).toBe('2026-12-16');
  });

  it('can differ by two days for the same moment in different time zones', () => {
    const moment = '2026-12-16T10:30:00Z';
    expect(today(fixedClock(moment, 'Pacific/Kiritimati'))).toBe('2026-12-17'); // UTC+14
    expect(today(fixedClock(moment, 'Pacific/Pago_Pago'))).toBe('2026-12-15'); // UTC-11
  });

  it('changes at local midnight, not UTC midnight', () => {
    // New York is UTC-5 in December.
    expect(today(fixedClock('2026-12-17T04:59:59Z', 'America/New_York'))).toBe('2026-12-16');
    expect(today(fixedClock('2026-12-17T05:00:00Z', 'America/New_York'))).toBe('2026-12-17');
  });

  describe('around daylight saving changes', () => {
    it('keeps the date when clocks go forward at night (Lisbon, March)', () => {
      // 01:00 local jumps to 02:00.
      expect(today(fixedClock('2026-03-29T00:59:59Z', 'Europe/Lisbon'))).toBe('2026-03-29');
      expect(today(fixedClock('2026-03-29T01:00:00Z', 'Europe/Lisbon'))).toBe('2026-03-29');
    });

    it('keeps the date through the repeated hour when clocks go back (Lisbon, October)', () => {
      // 01:30 local happens twice.
      expect(today(fixedClock('2026-10-25T00:30:00Z', 'Europe/Lisbon'))).toBe('2026-10-25');
      expect(today(fixedClock('2026-10-25T01:30:00Z', 'Europe/Lisbon'))).toBe('2026-10-25');
    });

    it('moves to the new day when midnight itself is skipped (São Paulo, 2018)', () => {
      // Clocks jumped from 00:00 to 01:00, so 4 November had no midnight.
      expect(today(fixedClock('2018-11-04T02:59:59Z', 'America/Sao_Paulo'))).toBe('2018-11-03');
      expect(today(fixedClock('2018-11-04T03:00:00Z', 'America/Sao_Paulo'))).toBe('2018-11-04');
    });

    it('skips a whole day when a time zone moves across the date line (Samoa, 2011)', () => {
      // 30 December 2011 never happened in Samoa.
      expect(today(fixedClock('2011-12-30T09:59:59Z', 'Pacific/Apia'))).toBe('2011-12-29');
      expect(today(fixedClock('2011-12-30T10:00:00Z', 'Pacific/Apia'))).toBe('2011-12-31');
    });
  });

  it('follows the time zone when the user travels, at the same moment', () => {
    let timeZone = 'Europe/Lisbon';
    const moment = Temporal.Instant.from('2026-12-16T23:30:00Z');
    const travellingClock: Clock = { now: () => moment, timeZone: () => timeZone };
    expect(today(travellingClock)).toBe('2026-12-16');
    timeZone = 'Asia/Tokyo';
    expect(today(travellingClock)).toBe('2026-12-17');
  });
});

describe('systemClock', () => {
  it('gives a valid date and time zone', () => {
    expect(isLocalDate(today(systemClock))).toBe(true);
    expect(systemClock.timeZone()).not.toBe('');
  });
});
