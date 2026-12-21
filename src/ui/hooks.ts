import { useEffect, useState, useSyncExternalStore } from 'react';
import type { LocalDate } from '../domain/localDate';
import type { Planner } from '../domain/planner';

/** True while `query` matches, updating when it changes. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const list = window.matchMedia(query);
      list.addEventListener('change', onChange);
      return () => list.removeEventListener('change', onChange);
    },
    () => window.matchMedia(query).matches,
  );
}

/** The window's width in CSS pixels, updating on resize. */
export function useWindowWidth(): number {
  return useSyncExternalStore(
    (onChange) => {
      window.addEventListener('resize', onChange);
      return () => window.removeEventListener('resize', onChange);
    },
    () => window.innerWidth,
  );
}

/**
 * Today's date, kept current: when the app becomes visible again or gets
 * focus on a new local day, today changes and rollover runs (FR-16). There
 * is no midnight timer (ADR-005).
 */
export function useToday(planner: Planner, onError: (error: unknown) => void): LocalDate {
  const [today, setToday] = useState(() => planner.today());

  useEffect(() => {
    let cancelled = false;
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      planner.rolloverIfNeeded().catch(onError);
      const now = planner.today();
      if (!cancelled) setToday(now);
    };
    // Run once after the first render, so it never delays opening (NFR-10).
    const first = window.setTimeout(check, 0);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      cancelled = true;
      window.clearTimeout(first);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, [planner, onError]);

  return today;
}
