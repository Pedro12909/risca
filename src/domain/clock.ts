import { fromPlainDate, type LocalDate } from './localDate';
import { Temporal } from './temporal';

/**
 * Where the domain gets the current time from. Domain code never reads the
 * system time itself: it takes a `Clock`, so tests can fix the time and the
 * time zone (ADR-005, ADR-010).
 */
export interface Clock {
  /** The current moment. */
  readonly now: () => Temporal.Instant;
  /**
   * The user's IANA time zone right now, e.g. "Europe/Lisbon". Read on every
   * call because it changes when the user travels.
   */
  readonly timeZone: () => string;
}

/** The real clock, from the device's time and time zone settings. */
export const systemClock: Clock = {
  now: () => Temporal.Now.instant(),
  timeZone: () => Temporal.Now.timeZoneId(),
};

/**
 * A clock stopped at `instant` in `timeZone`, for tests.
 *
 * @param instant An ISO instant with an offset, e.g. "2026-03-29T00:30:00Z".
 */
export function fixedClock(instant: string, timeZone: string): Clock {
  const fixed = Temporal.Instant.from(instant);
  return {
    now: () => fixed,
    timeZone: () => timeZone,
  };
}

/** Today's date where the user is now. */
export function today(clock: Clock): LocalDate {
  return fromPlainDate(clock.now().toZonedDateTimeISO(clock.timeZone()).toPlainDate());
}
