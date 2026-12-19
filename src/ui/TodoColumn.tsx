import { useState } from 'react';
import type { Item } from '../domain/columns';
import type { Id } from '../domain/ids';
import { normalizeText } from '../domain/text';
import type { TodoPlace } from '../domain/records';
import { m } from '../paraglide/messages.js';
import { useApp } from './context';
import { isDropLineAt, useColumnDrop, useDragState } from './drag';
import { placeKey } from './placeKey';
import { TodoInput, type InputExit } from './TodoInput';
import { TodoRow } from './TodoRow';

/** A todo typed but not yet back from the database. */
interface PendingTodo {
  /** The id it is saved with, so it hides as soon as the saved todo appears. */
  readonly id: Id;
  readonly text: string;
}

interface TodoColumnProps {
  readonly place: TodoPlace;
  readonly items: readonly Item[];
  /** The column's name, for the "Add a todo to …" label. */
  readonly name: string;
}

/**
 * How many ruled rows a column shows at least, like the lines of a notebook
 * page. Lists get fewer so the shelf stays short.
 */
const MIN_ROWS = { day: 10, list: 6 } as const;

/**
 * The todos of one day or list on ruled rows, then empty rows up to the
 * minimum, then "+ Add" (FR-12). Clicking an empty row also starts a todo
 * on the first free row; the "+ Add" button is the keyboard and
 * screen-reader way.
 */
export function TodoColumn({ place, items, name }: TodoColumnProps) {
  const { planner, perform, cursor, setCursor, moveCursorToColumn } = useApp();
  const { target } = useDragState();
  const dropRef = useColumnDrop(place, items.length);
  const key = placeKey(place);
  const isAdding = cursor?.column === key && cursor.item === null;
  const startAdding = () => setCursor({ column: key, item: null });

  // Todos just typed, shown at once until the saved ones arrive through the
  // live query a few frames later, so Enter never makes the row blink.
  const [pending, setPending] = useState<readonly PendingTodo[]>([]);
  const shownPending = pending.filter((todo) => !items.some((item) => item.key === todo.id));
  // Once a saved todo has arrived, forget its pending copy, so it can never
  // reappear if the todo later leaves this column (undo, move, swipe). This
  // is React's "adjust state when a prop changes" pattern, done in render.
  const [itemsSeen, setItemsSeen] = useState(items);
  if (itemsSeen !== items) {
    setItemsSeen(items);
    if (shownPending.length !== pending.length) setPending(shownPending);
  }

  const add = (text: string) => {
    const id = planner.newId();
    const clean = normalizeText(text);
    setPending((current) => [...current, { id, text: clean }]);
    void perform({ action: 'addTodo', text: clean }, () => planner.addTodo(place, text, id)).then(
      (saved) => {
        if (!saved) setPending((current) => current.filter((todo) => todo.id !== id));
      },
    );
  };

  // While not typing here, keep at least one empty row: the first one is
  // the button that starts a new todo.
  const emptyRows = Math.max(
    isAdding ? 0 : 1,
    MIN_ROWS[place.kind] - items.length - shownPending.length - (isAdding ? 1 : 0),
  );

  /** Saves what was typed, then puts the cursor where the key asked for. */
  const onExit = (text: string, exit: InputExit) => {
    if (exit !== 'escape' && text.trim() !== '') add(text);
    if (exit === 'next' || exit === 'previous') moveCursorToColumn(place, exit === 'next' ? 1 : -1);
    else if (exit !== 'enter' || text.trim() === '') setCursor(null);
    // Enter with text keeps the cursor on the next row of this column.
  };

  return (
    <div className="column-body" ref={dropRef}>
      <ul className="todos">
        {items.map((item, index) => (
          <TodoRow
            key={item.key}
            item={item}
            place={place}
            index={index}
            count={items.length}
            nextKey={items[index + 1]?.key ?? null}
            dropLineAbove={isDropLineAt(target, place, index)}
          />
        ))}
        {shownPending.map((todo) => (
          <li key={`pending-${todo.id}`} className="todo" aria-hidden="true">
            <div className="todo-content">
              <span className="todo-check">
                <span className="box" />
              </span>
              <span className="todo-text">
                <span className="todo-label">{todo.text}</span>
              </span>
            </div>
          </li>
        ))}
        {isDropLineAt(target, place, items.length) && (
          <li className="drop-line" aria-hidden="true" />
        )}
      </ul>
      {isAdding && (
        <div className="todo-row-input">
          <span className="todo-check" data-dim aria-hidden="true">
            <span className="box" />
          </span>
          <TodoInput mode="add" label={m.add_todo_to({ column: name })} onExit={onExit} />
        </div>
      )}
      {Array.from({ length: emptyRows }, (_, row) =>
        row === 0 && !isAdding ? (
          // The first empty row is the keyboard and screen-reader way to add
          // a todo here (FR-12); with focus it shows a dimmed circle.
          <button
            key={row}
            type="button"
            className="empty-row add-row"
            aria-label={m.add_todo_to({ column: name })}
            onClick={startAdding}
          >
            <span className="todo-check" data-dim aria-hidden="true">
              <span className="box" />
            </span>
          </button>
        ) : (
          // Clicking any other empty row also starts a todo on the first free row.
          <div key={row} className="empty-row" aria-hidden="true" onClick={startAdding} />
        ),
      )}
    </div>
  );
}
