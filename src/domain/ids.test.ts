import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { fixedClock, type Clock } from './clock';
import { isId, newId, parseId, type RandomBytes } from './ids';
import { Temporal } from './temporal';

const zeroBytes: RandomBytes = (length) => new Uint8Array(length);
const maxBytes: RandomBytes = (length) => new Uint8Array(length).fill(0xff);

/** A clock at a given number of milliseconds since 1970 (UTC). */
function clockAt(epochMilliseconds: number): Clock {
  const instant = Temporal.Instant.fromEpochMilliseconds(epochMilliseconds);
  return { now: () => instant, timeZone: () => 'UTC' };
}

/** Milliseconds from 1970 up to the largest 48-bit time UUIDv7 can hold. */
const epochMilliseconds = fc.integer({ min: 0, max: 2 ** 48 - 1 });
const randomBytes = fc.uint8Array({ minLength: 16, maxLength: 16 });

describe('newId', () => {
  // 2026-12-16T10:30:00Z is 1797417000000 ms, which is 0x01a27e66dc40.
  const clock = fixedClock('2026-12-16T10:30:00Z', 'UTC');

  it('lays out time, version and variant as RFC 9562 specifies', () => {
    // time (48 bits) - version 7 - variant 10xx - random bits
    expect(newId(clock, zeroBytes)).toBe('01a27e66-dc40-7000-8000-000000000000');
    expect(newId(clock, maxBytes)).toBe('01a27e66-dc40-77ff-bfff-ffffffffffff');
  });

  it('asks for 16 random bytes', () => {
    const lengths: number[] = [];
    newId(clock, (length) => {
      lengths.push(length);
      return new Uint8Array(length);
    });
    expect(lengths).toEqual([16]);
  });

  it('always makes a valid id that starts with the time', () => {
    fc.assert(
      fc.property(epochMilliseconds, randomBytes, (ms, bytes) => {
        const id = newId(clockAt(ms), () => bytes);
        expect(isId(id)).toBe(true);
        const timeHex = id.replace(/-/g, '').slice(0, 12);
        expect(parseInt(timeHex, 16)).toBe(ms);
      }),
    );
  });

  it('sorts ids made in a later millisecond after earlier ones', () => {
    fc.assert(
      fc.property(
        epochMilliseconds,
        epochMilliseconds,
        randomBytes,
        randomBytes,
        (t1, t2, r1, r2) => {
          fc.pre(t1 !== t2);
          const [earlier, later] = t1 < t2 ? [t1, t2] : [t2, t1];
          const a = newId(clockAt(earlier), () => r1);
          const b = newId(clockAt(later), () => r2);
          expect(a < b).toBe(true);
        },
      ),
    );
  });
});

describe('isId and parseId', () => {
  it('accepts a lowercase UUIDv7', () => {
    const value = '01a27e66-dc40-7000-8000-000000000000';
    expect(isId(value)).toBe(true);
    expect(parseId(value)).toBe(value);
  });

  it.each([
    ['a UUIDv4', '0b5f3f0e-7c1a-4d8e-9a6b-2f3c4d5e6f70'],
    ['an uppercase UUIDv7', '01A27E66-DC40-7000-8000-000000000000'],
    ['a UUID without dashes', '01a27e66dc4070008000000000000000'],
    ['the nil UUID', '00000000-0000-0000-0000-000000000000'],
    ['an empty string', ''],
    ['some text', 'groceries'],
  ])('rejects %s', (_, value) => {
    expect(isId(value)).toBe(false);
    expect(() => parseId(value)).toThrow(RangeError);
  });
});
