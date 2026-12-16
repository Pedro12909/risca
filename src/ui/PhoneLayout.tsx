import type { DayColumn, ListColumn } from '../domain/columns';
import type { LocalDate } from '../domain/localDate';
import { DayColumnView } from './DayColumnView';

/** Portrait phones: one day at a time (FR-60). Filled in by the phone layout step. */
export function PhoneLayout({
  date,
  column,
}: {
  readonly date: LocalDate;
  readonly column: DayColumn | undefined;
  readonly lists: readonly ListColumn[];
  readonly onMove: (days: number) => void;
}) {
  return (
    <main className="week">
      <DayColumnView column={column ?? { date, items: [] }} />
    </main>
  );
}
