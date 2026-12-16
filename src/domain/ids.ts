import { v7 as uuidv7, validate as isUuid, version as uuidVersion } from 'uuid';
import type { Clock } from './clock';

/**
 * A record id: a lowercase UUIDv7 made on the device (ADR-004).
 *
 * UUIDv7 starts with the creation time in milliseconds, so ids roughly sort
 * by when they were made, and the 74 random bits mean two devices never
 * produce the same id.
 */
export type Id = string & { readonly __brand: 'Id' };

/**
 * Returns `length` cryptographically random bytes. Injected so the domain
 * does not call browser APIs; the real one is `cryptoRandomBytes` in
 * src/platform/randomBytes.ts.
 */
export type RandomBytes = (length: number) => Uint8Array;

const UUID_BYTES = 16;

/** True if `value` is a UUIDv7 string. */
export function isId(value: string): value is Id {
  return isUuid(value) && uuidVersion(value) === 7 && value === value.toLowerCase();
}

/** Checks and brands an id string. Throws if it is not a lowercase UUIDv7. */
export function parseId(value: string): Id {
  if (!isId(value)) {
    throw new RangeError(`Not a lowercase UUIDv7: ${JSON.stringify(value)}`);
  }
  return value;
}

/**
 * A new id stamped with the clock's current time.
 *
 * Time and randomness are both passed to `uuid`, so it never reads the
 * system clock or the browser's crypto itself. Ids made in the same
 * millisecond are not guaranteed to sort in creation order; nothing relies
 * on that, because todos are ordered by their order key (see ordering.ts).
 */
export function newId(clock: Clock, randomBytes: RandomBytes): Id {
  return parseId(
    uuidv7({
      msecs: clock.now().epochMilliseconds,
      random: randomBytes(UUID_BYTES),
    }),
  );
}
