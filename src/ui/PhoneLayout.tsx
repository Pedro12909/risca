import { useState } from 'react';
import { Button } from 'react-aria-components';
import type { DayColumn, ListColumn } from '../domain/columns';
import type { Id } from '../domain/ids';
import type { LocalDate } from '../domain/localDate';
import { m } from '../paraglide/messages.js';
import { useApp } from './context';
import {
  capitalise,
  formatDayMonth,
  formatDayNumber,
  formatFullDate,
  formatRelativeDay,
  formatWeekday,
} from './format';
import { Icon } from './icons';
import { ListColumnView } from './ListColumnView';
import { usePageSwipe } from './swipe';
import { TodoColumn } from './TodoColumn';

interface PhoneLayoutProps {
  readonly date: LocalDate;
  readonly column: DayColumn | undefined;
  readonly lists: readonly ListColumn[];
  readonly onMove: (days: number) => void;
}

/**
 * Portrait phones (FR-60, FR-61): one day at a time, swiped left and right,
 * and the lists on their own tab, reached from a tab bar at the bottom.
 */
export function PhoneLayout({ date, column, lists, onMove }: PhoneLayoutProps) {
  const [tab, setTab] = useState<'days' | 'lists'>('days');

  return (
    <div className="phone">
      {tab === 'days' ? (
        <PhoneDay date={date} column={column} onMove={onMove} />
      ) : (
        <PhoneLists lists={lists} />
      )}
      <nav className="tab-bar" aria-label={m.tab_bar_label()}>
        <TabButton
          icon="days"
          label={m.tab_days()}
          selected={tab === 'days'}
          onPress={() => setTab('days')}
        />
        <TabButton
          icon="lists"
          label={m.tab_lists()}
          selected={tab === 'lists'}
          onPress={() => setTab('lists')}
        />
      </nav>
    </div>
  );
}

function TabButton(props: {
  readonly icon: 'days' | 'lists';
  readonly label: string;
  readonly selected: boolean;
  readonly onPress: () => void;
}) {
  return (
    <Button
      className="tab"
      aria-current={props.selected ? 'page' : undefined}
      data-selected={props.selected || undefined}
      onPress={props.onPress}
    >
      <Icon name={props.icon} />
      {props.label}
    </Button>
  );
}

function PhoneDay({
  date,
  column,
  onMove,
}: {
  readonly date: LocalDate;
  readonly column: DayColumn | undefined;
  readonly onMove: (days: number) => void;
}) {
  const { today } = useApp();
  const swipe = usePageSwipe((direction) => onMove(direction));
  const isToday = date === today;
  const fullDate = formatFullDate(date);
  const name = isToday ? m.day_label_today({ date: fullDate }) : fullDate;

  return (
    <main className="phone-day" {...swipe}>
      <div className="phone-day-header">
        <span className="date-number" data-today={isToday || undefined} aria-hidden="true">
          {formatDayNumber(date)}
        </span>
        <h2 className="phone-weekday">
          <span className="visually-hidden">{name}</span>
          <span aria-hidden="true">{formatWeekday(date)}</span>
          <span className="phone-relative" aria-hidden="true">
            {`${capitalise(formatRelativeDay(date, today))}, ${formatDayMonth(date)}`}
          </span>
        </h2>
        <Button
          className="round-button phone-nav"
          aria-label={m.previous_day()}
          onPress={() => onMove(-1)}
        >
          <Icon name="chevronLeft" />
        </Button>
        <Button
          className="round-button phone-nav"
          aria-label={m.next_day()}
          onPress={() => onMove(1)}
        >
          <Icon name="chevronRight" />
        </Button>
      </div>
      <TodoColumn
        place={{ kind: 'day', date }}
        items={column?.items ?? []}
        name={name}
        addLabel={m.add_todo_phone()}
      />
      <p className="swipe-hint">{m.swipe_hint()}</p>
    </main>
  );
}

function PhoneLists({ lists }: { readonly lists: readonly ListColumn[] }) {
  const { planner, perform } = useApp();
  const [selectedId, setSelectedId] = useState<Id | null>(null);
  const [renamingId, setRenamingId] = useState<Id | null>(null);
  const selectedIndex = Math.max(
    0,
    lists.findIndex((column) => column.list.id === selectedId),
  );
  const selected = lists[selectedIndex];

  const addList = () => {
    const name = m.list_new_default_name();
    void perform({ action: 'addList', text: name }, async () => {
      const id = await planner.addList(name);
      setSelectedId(id);
      setRenamingId(id);
    });
  };

  return (
    <main className="phone-lists">
      <h2 className="phone-lists-title">{m.lists_label()}</h2>
      <div className="pills" role="group" aria-label={m.lists_label()}>
        {lists.map((column, index) => (
          <Button
            key={column.list.id}
            className="pill"
            aria-pressed={index === selectedIndex}
            data-selected={index === selectedIndex || undefined}
            onPress={() => setSelectedId(column.list.id)}
          >
            {column.list.name}
          </Button>
        ))}
        <Button className="pill" aria-label={m.list_new_short()} onPress={addList}>
          +
        </Button>
      </div>
      {selected !== undefined && (
        <ListColumnView
          key={selected.list.id === renamingId ? `${selected.list.id}:rename` : selected.list.id}
          column={selected}
          index={selectedIndex}
          count={lists.length}
          startRenaming={selected.list.id === renamingId}
          onRenamed={() => setRenamingId(null)}
          addLabel={m.add_to_list({ name: selected.list.name })}
        />
      )}
    </main>
  );
}
