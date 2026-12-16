import { describe, expect, it } from 'vitest';
import { cryptoRandomBytes } from './randomBytes';

describe('cryptoRandomBytes', () => {
  it('returns the number of bytes asked for', () => {
    expect(cryptoRandomBytes(16)).toHaveLength(16);
    expect(cryptoRandomBytes(0)).toHaveLength(0);
  });

  it('returns a fresh array each call, not a shared buffer', () => {
    const first = cryptoRandomBytes(16);
    const copy = Uint8Array.from(first);
    cryptoRandomBytes(16);
    expect(first).toEqual(copy);
  });
});
