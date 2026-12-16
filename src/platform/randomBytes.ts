import type { RandomBytes } from '../domain/ids';

/** Random bytes from the Web Crypto API, available in every supported browser. */
export const cryptoRandomBytes: RandomBytes = (length) =>
  crypto.getRandomValues(new Uint8Array(length));
