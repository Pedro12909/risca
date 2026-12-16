import type { ReactNode } from 'react';
import type { Item } from '../domain/columns';
import type { TodoPlace } from '../domain/records';
import { m } from '../paraglide/messages.js';
import { useApp } from './context';
import { placeKey } from './placeKey';
import { TodoInput } from './TodoInput';
import { TodoRow } from './TodoRow';

interface TodoColumnProps {
  readonly place: TodoPlace;
  readonly items: readonly Item[];
  /** The column's name, for the "Add a todo to …" label. */
  readonly name: string;
  readonly addLabel?: string;
  /** Renders each row; defaults to a plain TodoRow. The drag layer wraps rows. */
  readonly renderRow?: (item: Item, index: number) => ReactNode;
}

/** The todos of one day or list, then "+ Add" and empty space that also adds (FR-12). */
export function TodoColumn({ place, items, name, addLabel, renderRow }: TodoColumnProps) {
  const { planner, perform, adding, setAdding } = useApp();
  const key = placeKey(place);
  const isAdding = adding === key;

  const add = (text: string) =>
    perform({ action: 'addTodo', text: text.trim() }, () => planner.addTodo(place, text));

  return (
    <>
      <ul className="todos">
        {items.map((item, index) =>
          renderRow ? (
            renderRow(item, index)
          ) : (
            <TodoRow key={item.key} item={item} place={place} index={index} count={items.length} />
          ),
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
    </>
  );
}
