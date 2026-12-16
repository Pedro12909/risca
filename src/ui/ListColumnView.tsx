import { useId, useState } from 'react';
import {
  Button,
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
  Separator,
  type Key,
} from 'react-aria-components';
import type { ListColumn } from '../domain/columns';
import { m } from '../paraglide/messages.js';
import { useApp } from './context';
import { useListDrag } from './drag';
import { Icon } from './icons';
import { TodoColumn } from './TodoColumn';
import { TodoInput } from './TodoInput';

interface ListColumnViewProps {
  readonly column: ListColumn;
  readonly index: number;
  readonly count: number;
  /** Starts with the name in edit mode, for a list just made (FR-23). */
  readonly startRenaming?: boolean;
  readonly onRenamed?: () => void;
  /** The text of the "add" button, if not the default "+ Add". */
  readonly addLabel?: string;
}

/** One list on the shelf: its name, its menu, then its todos (FR-24, FR-25). */
export function ListColumnView({
  column,
  index,
  count,
  startRenaming = false,
  onRenamed,
  addLabel,
}: ListColumnViewProps) {
  const { planner, perform } = useApp();
  const { list } = column;
  const headingId = useId();
  const [renaming, setRenaming] = useState(startRenaming);
  const dragProps = useListDrag(column, index);

  const rename = (name: string) => {
    if (name.trim() === '' || name.trim() === list.name) return;
    void perform({ action: 'renameList', text: name.trim() }, () =>
      planner.renameList(list.id, name),
    );
  };

  const onAction = (key: Key) => {
    if (key === 'rename') setRenaming(true);
    else if (key === 'left' || key === 'right') {
      void perform({ action: 'moveList', text: list.name }, () =>
        planner.moveList(list.id, index + (key === 'left' ? -1 : 1)),
      );
    } else if (key === 'delete') {
      void perform({ action: 'deleteList', text: list.name }, () => planner.deleteList(list.id), {
        toast: true,
      });
    }
  };

  return (
    <section className="column" aria-labelledby={headingId}>
      <div className="list-header" {...(renaming ? {} : dragProps)}>
        {renaming ? (
          <TodoInput
            mode="edit"
            className="list-name-input-wrap"
            label={m.list_name_label()}
            initialText={list.name}
            onExit={(name, exit) => {
              if (exit !== 'escape') rename(name);
              setRenaming(false);
              onRenamed?.();
            }}
          />
        ) : (
          <h3 id={headingId} className="list-heading">
            <button type="button" className="list-name" onClick={() => setRenaming(true)}>
              {list.name}
            </button>
          </h3>
        )}
        <MenuTrigger>
          <Button className="todo-menu-button" aria-label={m.list_actions({ name: list.name })}>
            <Icon name="more" />
          </Button>
          <Popover className="popover" placement="bottom end">
            <Menu className="menu" onAction={onAction}>
              <MenuItem id="rename" className="menu-item">
                {m.list_rename()}
              </MenuItem>
              <MenuItem id="left" className="menu-item" isDisabled={index === 0}>
                {m.list_move_left()}
              </MenuItem>
              <MenuItem id="right" className="menu-item" isDisabled={index >= count - 1}>
                {m.list_move_right()}
              </MenuItem>
              <Separator className="menu-separator" />
              <MenuItem id="delete" className="menu-item" data-danger>
                {m.list_delete()}
              </MenuItem>
            </Menu>
          </Popover>
        </MenuTrigger>
      </div>
      <TodoColumn
        place={{ kind: 'list', listId: list.id }}
        items={column.items}
        name={list.name}
        addLabel={addLabel}
      />
    </section>
  );
}
