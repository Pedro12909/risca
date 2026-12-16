// The single place the domain gets Temporal from (ADR-011).
//
// We always use the polyfill, even where the runtime has a native Temporal,
// so every browser and the tests run the same implementation. Once both
// supported Safari versions ship Temporal, this file can switch to the
// native global and nothing else has to change.
export { Temporal } from 'temporal-polyfill';
