import { useState, type ReactNode } from 'react';
import { Button } from 'react-aria-components';
import type { Item, ListColumn } from '../domain/columns';
import type { Id } from '../domain/ids';
import { m } from '../paraglide/messages.js';
import { readBooleanPreference, writeBooleanPreference } from '../platform/preferences';
import { useApp } from './context';
import { Icon } from './icons';
import { ListColumnView } from './ListColumnView';

interface ShelfProps {
  readonly lists: readonly ListColumn[];
  readonly renderRow?: (
    column: ListColumn,
  ) => ((item: Item, index: number) => ReactNode) | undefined;
}

/**
 * The lists shelf under the week (FR-20 to FR-25): one row of lists that
 * scrolls sideways, folded away with the "Lists" toggle, which is remembered.
 */
export function Shelf({ lists, renderRow }: ShelfProps) {
  const { planner, perform } = useApp();
  const [open, setOpen] = useState(() => readBooleanPreference('shelfOpen', true));
  const [renamingId, setRenamingId] = useState<Id | null>(null);

  const toggle = () => {
    setOpen(!open);
    writeBooleanPreference('shelfOpen', !open);
  };

  const addList = () => {
    const name = m.list_new_default_name();
    void perform({ action: 'addList', text: name }, async () => {
      const id = await planner.addList(name);
      setOpen(true);
      setRenamingId(id);
    });
  };

  return (
    <section className="shelf" aria-label={m.lists_label()}>
      <div className="shelf-bar">
        <button type="button" className="shelf-toggle" aria-expanded={open} onClick={toggle}>
          <Icon name="chevronDown" />
          {m.lists_toggle()}
        </button>
        <Button className="pill-button" onPress={addList}>
          {m.list_new()}
        </Button>
      </div>
      {open && (
        <div className="shelf-lists">
          {lists.map((column, index) => (
            <ListColumnView
              key={column.list.id}
              column={column}
              index={index}
              count={lists.length}
              startRenaming={column.list.id === renamingId}
              onRenamed={() => setRenamingId(null)}
              renderRow={renderRow?.(column)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
