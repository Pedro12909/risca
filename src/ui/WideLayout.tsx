import type { DayColumn, ListColumn } from '../domain/columns';
import { m } from '../paraglide/messages.js';
import { DayColumnView } from './DayColumnView';
import { Shelf } from './Shelf';

/** Desktop and landscape: the visible days side by side, the lists shelf below (FR-1, FR-20). */
export function WideLayout({
  days,
  lists,
}: {
  readonly days: readonly DayColumn[];
  readonly lists: readonly ListColumn[];
}) {
  return (
    <>
      <main className="week" aria-label={m.week_label()}>
        {days.map((column) => (
          <DayColumnView key={column.date} column={column} />
        ))}
      </main>
      <Shelf lists={lists} />
    </>
  );
}
