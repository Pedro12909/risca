import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { Clock } from './clock';
import {
  compareHlc,
  formatHlc,
  hlcParts,
  isHlc,
  MAX_COUNTER,
  nextHlc,
  parseHlc,
  type Hlc,
  type HlcParts,
} from './hlc';
import { parseId, type Id } from './ids';
import { Temporal } from './temporal';

const deviceA = parseId('01a27e66-dc40-7000-8000-00000000000a');
const deviceB = parseId('01a27e66-dc40-7000-8000-00000000000b');

// 2026-12-16T10:30:00.000Z
const T = 1_797_417_000_000;

/** A clock at a given number of milliseconds since 1970 (UTC). */
function clockAt(epochMilliseconds: number): Clock {
  const instant = Temporal.Instant.fromEpochMilliseconds(epochMilliseconds);
  return { now: () => instant, timeZone: () => 'UTC' };
}

/** The timestamp with these parts; device A unless given. */
function at(ms: number, c: number, device: Id = deviceA): Hlc {
  return formatHlc({ wallMs: ms, counter: c, deviceId: device });
}

/** Time order written out part by part, to check the string order against. */
function byParts(a: HlcParts, b: HlcParts): number {
  return (
    a.wallMs - b.wallMs ||
    a.counter - b.counter ||
    (a.deviceId < b.deviceId ? -1 : a.deviceId > b.deviceId ? 1 : 0)
  );
}

/** Milliseconds from 1970 to the end of 9999, the range an HLC can write. */
const wallMs = fc.integer({ min: 0, max: 253_402_300_799_999 });
const counter = fc.integer({ min: 0, max: MAX_COUNTER });
const deviceId = fc.uuid({ version: 7 }).map(parseId);
const hlcPartsArb = fc.record<HlcParts>({ wallMs, counter, deviceId });

describe('formatHlc', () => {
  it('writes the time, a 4-digit hex counter and the device id', () => {
    expect(formatHlc({ wallMs: T, counter: 0, deviceId: deviceA })).toBe(
      '2026-12-16T10:30:00.000Z-0000-01a27e66-dc40-7000-8000-00000000000a',
    );
    expect(formatHlc({ wallMs: T + 5, counter: 0xbeef, deviceId: deviceA })).toBe(
      '2026-12-16T10:30:00.005Z-beef-01a27e66-dc40-7000-8000-00000000000a',
    );
  });

  it.each([
    ['a negative counter', -1],
    ['a counter above 4 hex digits', MAX_COUNTER + 1],
    ['a fractional counter', 1.5],
  ])('rejects %s', (_, badCounter) => {
    expect(() => formatHlc({ wallMs: T, counter: badCounter, deviceId: deviceA })).toThrow(
      RangeError,
    );
  });

  it('rejects a time after the year 9999', () => {
    expect(() => formatHlc({ wallMs: 253_402_300_800_000, counter: 0, deviceId: deviceA })).toThrow(
      RangeError,
    );
  });

  it('reads back the same parts it wrote', () => {
    fc.assert(
      fc.property(hlcPartsArb, (parts) => {
        expect(hlcParts(formatHlc(parts))).toEqual(parts);
      }),
    );
  });

  it('sorts as strings in the same order as by time, then counter, then device', () => {
    fc.assert(
      fc.property(hlcPartsArb, hlcPartsArb, (a, b) => {
        expect(Math.sign(compareHlc(formatHlc(a), formatHlc(b)))).toBe(Math.sign(byParts(a, b)));
      }),
    );
  });
});

describe('isHlc and parseHlc', () => {
  const valid = '2026-12-16T10:30:00.000Z-0000-01a27e66-dc40-7000-8000-00000000000a';

  it('accepts a valid timestamp', () => {
    expect(isHlc(valid)).toBe(true);
    expect(parseHlc(valid)).toBe(valid);
  });

  it.each([
    ['an empty string', ''],
    ['no device id', '2026-12-16T10:30:00.000Z-0000'],
    ['a device id that is not a UUIDv7', '2026-12-16T10:30:00.000Z-0000-device-a'],
    ['an uppercase counter', '2026-12-16T10:30:00.000Z-BEEF-01a27e66-dc40-7000-8000-00000000000a'],
    ['a 3-digit counter', '2026-12-16T10:30:00.000Z-000-01a27e66-dc40-7000-8000-00000000000a'],
    ['no milliseconds', '2026-12-16T10:30:00Z-0000-01a27e66-dc40-7000-8000-00000000000a'],
    [
      'a time zone offset',
      '2026-12-16T10:30:00.000+01:00-0000-01a27e66-dc40-7000-8000-00000000000a',
    ],
    ['month 13', '2026-13-16T10:30:00.000Z-0000-01a27e66-dc40-7000-8000-00000000000a'],
    ['a leap second', '2026-12-31T23:59:60.000Z-0000-01a27e66-dc40-7000-8000-00000000000a'],
  ])('rejects %s', (_, value) => {
    expect(isHlc(value)).toBe(false);
    expect(() => parseHlc(value)).toThrow(RangeError);
  });
});

describe('nextHlc', () => {
  it('starts at the current time with counter 0', () => {
    expect(nextHlc(null, clockAt(T), deviceA)).toBe(at(T, 0));
  });

  it('uses the current time and resets the counter when the clock has moved on', () => {
    expect(nextHlc(at(T, 7), clockAt(T + 1), deviceA)).toBe(at(T + 1, 0));
  });

  it('counts up within the same millisecond', () => {
    expect(nextHlc(at(T, 0), clockAt(T), deviceA)).toBe(at(T, 1));
    expect(nextHlc(at(T, 1), clockAt(T), deviceA)).toBe(at(T, 2));
  });

  it('keeps going up when the clock is set back', () => {
    // The device clock jumped back an hour; the timestamp must not.
    expect(nextHlc(at(T, 3), clockAt(T - 3_600_000), deviceA)).toBe(at(T, 4));
  });

  it('moves the time on by 1 ms when the counter is full', () => {
    expect(nextHlc(at(T, MAX_COUNTER), clockAt(T), deviceA)).toBe(at(T + 1, 0));
  });

  it('stamps the given device, whichever device made the previous one', () => {
    expect(nextHlc(at(T, 0, deviceB), clockAt(T), deviceA)).toBe(at(T, 1, deviceA));
  });

  it('never repeats or goes back, whatever the clock does', () => {
    // The clock wanders: small steps forward, repeats, and jumps back.
    const clockSteps = fc.array(fc.integer({ min: -100_000, max: 100 }), {
      minLength: 1,
      maxLength: 300,
    });
    fc.assert(
      fc.property(clockSteps, (steps) => {
        let now = T;
        let previous: Hlc | null = null;
        for (const step of steps) {
          now += step;
          const next = nextHlc(previous, clockAt(now), deviceA);
          if (previous !== null) {
            expect(compareHlc(previous, next)).toBeLessThan(0);
          }
          previous = next;
        }
      }),
    );
  });

  it('never gives two devices the same timestamp', () => {
    fc.assert(
      fc.property(wallMs, (ms) => {
        const a = nextHlc(null, clockAt(ms), deviceA);
        const b = nextHlc(null, clockAt(ms), deviceB);
        expect(compareHlc(a, b)).not.toBe(0);
      }),
    );
  });
});
