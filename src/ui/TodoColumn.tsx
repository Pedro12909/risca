import type { Item } from '../domain/columns';
import type { TodoPlace } from '../domain/records';
import { m } from '../paraglide/messages.js';
import { useApp } from './context';
import { isDropLineAt, useColumnDrop, useDragState } from './drag';
import { placeKey } from './placeKey';
import { TodoInput } from './TodoInput';
import { TodoRow } from './TodoRow';

interface TodoColumnProps {
  readonly place: TodoPlace;
  readonly items: readonly Item[];
  /** The column's name, for the "Add a todo to …" label. */
  readonly name: string;
  readonly addLabel?: string;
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
export function TodoColumn({ place, items, name, addLabel }: TodoColumnProps) {
  const { planner, perform, adding, setAdding } = useApp();
  const { target } = useDragState();
  const dropRef = useColumnDrop(place, items.length);
  const key = placeKey(place);
  const isAdding = adding === key;
  const emptyRows = Math.max(0, MIN_ROWS[place.kind] - items.length - (isAdding ? 1 : 0));

  const add = (text: string) =>
    perform({ action: 'addTodo', text: text.trim() }, () => planner.addTodo(place, text));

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
            dropLineAbove={isDropLineAt(target, place, index)}
          />
        ))}
        {isDropLineAt(target, place, items.length) && (
          <li className="drop-line" aria-hidden="true" />
        )}
      </ul>
      {isAdding && (
        <div className="todo-row-input">
          <TodoInput
            mode="add"
            label={m.add_todo_to({ column: name })}
            onSave={(text) => void add(text)}
            onClose={() => setAdding(null)}
          />
        </div>
      )}
      <div className="empty-rows" aria-hidden="true" onClick={() => setAdding(key)}>
        {Array.from({ length: emptyRows }, (_, row) => (
          <div key={row} className="empty-row" />
        ))}
      </div>
      {!isAdding && (
        <button
          type="button"
          className="add-button"
          aria-label={m.add_todo_to({ column: name })}
          onClick={() => setAdding(key)}
        >
          {addLabel ?? m.add_todo()}
        </button>
      )}
    </div>
  );
}
