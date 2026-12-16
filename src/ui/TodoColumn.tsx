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

/** The todos of one day or list, then "+ Add" and empty space that also adds (FR-12). */
export function TodoColumn({ place, items, name, addLabel }: TodoColumnProps) {
  const { planner, perform, adding, setAdding } = useApp();
  const { target } = useDragState();
  const dropRef = useColumnDrop(place, items.length);
  const key = placeKey(place);
  const isAdding = adding === key;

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
      {isAdding ? (
        <div className="todo-row-input">
          <TodoInput
            mode="add"
            label={m.add_todo_to({ column: name })}
            onSave={(text) => void add(text)}
            onClose={() => setAdding(null)}
          />
        </div>
      ) : (
        <button
          type="button"
          className="add-button"
          aria-label={m.add_todo_to({ column: name })}
          onClick={() => setAdding(key)}
        >
          {addLabel ?? m.add_todo()}
        </button>
      )}
      {/* Clicking the empty space below also adds; the button above is the accessible way. */}
      <div className="column-fill" aria-hidden="true" onClick={() => setAdding(key)} />
    </div>
  );
}
