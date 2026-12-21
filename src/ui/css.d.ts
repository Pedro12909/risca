import 'react';

declare module 'react' {
  /** CSS custom properties the app sets inline. */
  interface CSSProperties {
    /** How many day columns are visible; the lists shelf matches it. */
    '--days'?: number;
  }
}
