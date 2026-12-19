/**
 * A short vibration where supported, for drag lift and swipe actions
 * (FR-43). Browsers without vibration (such as Safari) do nothing.
 */
export function tick(): void {
  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
    try {
      navigator.vibrate(10);
    } catch {
      // Not allowed right now; vibration is only a nicety.
    }
  }
}
