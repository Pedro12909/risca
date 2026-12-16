import { useId, type ReactNode } from 'react';
import type { DayColumn, Item } from '../domain/columns';
import { m } from '../paraglide/messages.js';
import { useApp } from './context';
import { formatDayNumber, formatFullDate, formatWeekday } from './format';
import { TodoColumn } from './TodoColumn';

interface DayColumnViewProps {
  readonly column: DayColumn;
  readonly renderRow?: (item: Item, index: number) => ReactNode;
}

/** One day: its date header, with today highlighted (FR-4), then its todos. */
export function DayColumnView({ column, renderRow }: DayColumnViewProps) {
  const { today } = useApp();
  const headingId = useId();
  const isToday = column.date === today;
  const fullDate = formatFullDate(column.date);
  const name = isToday ? m.day_label_today({ date: fullDate }) : fullDate;

  return (
    <section className="column" aria-labelledby={headingId}>
      <h2 id={headingId} className="day-header" data-today={isToday || undefined}>
        <span className="visually-hidden">{name}</span>
        <span className="date-number" aria-hidden="true">
          {formatDayNumber(column.date)}
        </span>
        <span className="weekday" aria-hidden="true">
          {formatWeekday(column.date)}
        </span>
      </h2>
      <TodoColumn
        place={{ kind: 'day', date: column.date }}
        items={column.items}
        name={name}
        renderRow={renderRow}
      />
    </section>
  );
}
