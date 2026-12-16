import { useState } from 'react';
import {
  Button,
  Checkbox,
  Menu,
  MenuItem,
  MenuTrigger,
  Popover,
  Separator,
  SubmenuTrigger,
  type Key,
} from 'react-aria-components';
import type { Item } from '../domain/columns';
import { parseId } from '../domain/ids';
import { addDays, startOfNextWeek } from '../domain/localDate';
import { normalizeText } from '../domain/text';
import type { TodoPlace } from '../domain/records';
import { m } from '../paraglide/messages.js';
import { useApp } from './context';
import { useTodoDrag } from './drag';
import { useRowSwipe } from './swipe';
import { Icon } from './icons';
import { placeKey } from './placeKey';
import { TodoInput, type InputExit } from './TodoInput';

interface TodoRowProps {
  readonly item: Item;
  /** Where the row is shown, and its position there, for Move up and down. */
  readonly place: TodoPlace;
  readonly index: number;
  readonly count: number;
  /** Shows the line where a dragged todo will land, above this row. */
  readonly dropLineAbove?: boolean;
  /** The item below, where Enter moves the cursor; null if this is the last. */
  readonly nextKey?: string | null;
}

/** One todo: checkbox, text that edits inline, and its actions menu. */
export function TodoRow({
  item,
  place,
  index,
  count,
  dropLineAbove = false,
  nextKey = null,
}: TodoRowProps) {
  const app = useApp();
  const { planner, perform, askScope, today, lists, cursor, setCursor, moveCursorToColumn } = app;
  const column = placeKey(place);
  const editing = cursor?.column === column && cursor.item === item.key;
  const setEditing = (on: boolean) => setCursor(on ? { column, item: item.key } : null);
  const dragProps = useTodoDrag(item, place, index, editing);

  // Touch: swipe right to complete, left to push to the next day (FR-43).
  const nextDay = addDays(place.kind === 'day' ? place.date : today, 1);
  const swipe = useRowSwipe({
    enabled: !editing,
    onSwipeRight: () =>
      void perform(
        { action: item.done ? 'uncompleteTodo' : 'completeTodo', text: item.text },
        () => planner.setDone(item.ref, !item.done),
        { toast: true },
      ),
    onSwipeLeft: () =>
      void perform(
        { action: 'moveTodo', text: item.text },
        () => planner.moveTodoTo(item.ref, { kind: 'day', date: nextDay }),
        { toast: true },
      ),
  });
  const recurring = item.seriesId !== undefined;

  const toggleDone = () =>
    perform({ action: item.done ? 'uncompleteTodo' : 'completeTodo', text: item.text }, () =>
      planner.setDone(item.ref, !item.done),
    );

  const remove = async () => {
    const scope = recurring ? await askScope('delete') : 'one';
    if (scope === null) return;
    await perform(
      { action: 'deleteTodo', text: item.text },
      () => planner.deleteTodo(item.ref, scope),
      { toast: true },
    );
  };

  // The text just saved, shown at once while the database catches up, so
  // the row never flashes its old text. It applies only while the stored
  // text is still the one it replaced; any later change (such as an undo)
  // shows the stored text again.
  const [edited, setEdited] = useState<{ readonly text: string; readonly before: string } | null>(
    null,
  );
  const shownText = edited !== null && item.text === edited.before ? edited.text : item.text;

  const saveText = async (text: string) => {
    const clean = normalizeText(text);
    if (clean === '') return remove(); // clearing the text deletes (FR-13)
    if (clean === item.text) return;
    const scope = recurring ? await askScope('edit') : 'one';
    if (scope === null) return;
    setEdited({ text: clean, before: item.text });
    const saved = await perform({ action: 'editTodo', text: clean }, () =>
      planner.editText(item.ref, clean, scope),
    );
    if (!saved) setEdited(null);
  };

  /** Saves the edit, then puts the cursor where the key asked for. */
  const onExit = (text: string, exit: InputExit) => {
    if (exit === 'escape') return setCursor(null);
    void saveText(text);
    if (exit === 'next' || exit === 'previous') {
      moveCursorToColumn(place, exit === 'next' ? 1 : -1);
    } else if (exit === 'enter' && !recurring && text.trim() !== '') {
      // Enter moves down a row: into the next todo, or a new one after the last.
      setCursor({ column, item: nextKey });
    } else {
      // A repeating todo may ask which occurrences to change, so the
      // cursor stays put rather than racing that question.
      setCursor(null);
    }
  };

  const moveTo = (target: TodoPlace) =>
    perform({ action: 'moveTodo', text: item.text }, () => planner.moveTodoTo(item.ref, target));

  const moveBy = (step: number) =>
    perform({ action: 'moveTodo', text: item.text }, () =>
      planner.moveTodo(item.ref, place, index + step),
    );

  const onMenuAction = (key: Key) => {
    switch (key) {
      case 'edit':
        setEditing(true);
        break;
      case 'up':
        void moveBy(-1);
        break;
      case 'down':
        void moveBy(1);
        break;
      case 'repeat':
        app.openRepeat(item);
        break;
      case 'delete':
        void remove();
        break;
    }
  };

  const onMoveAction = (key: Key) => {
    const day = (offset: number): TodoPlace => ({ kind: 'day', date: addDays(today, offset) });
    if (key === 'today') void moveTo(day(0));
    else if (key === 'tomorrow') void moveTo(day(1));
    else if (key === 'nextWeek') void moveTo({ kind: 'day', date: startOfNextWeek(today) });
    else void moveTo({ kind: 'list', listId: parseId(String(key)) });
  };

  if (editing) {
    return (
      <li className="todo" data-editing>
        <span className="todo-check" data-dim aria-hidden="true">
          <span className="box" />
        </span>
        <TodoInput
          mode="edit"
          label={m.todo_input_label()}
          initialText={shownText}
          onExit={onExit}
        />
      </li>
    );
  }

  return (
    <>
      {dropLineAbove && <li className="drop-line" aria-hidden="true" />}
      <li
        className="todo"
        data-done={item.done || undefined}
        data-swiping={swipe.offset !== 0 || undefined}
        {...dragProps}
        {...swipe.handlers}
      >
        {swipe.offset !== 0 && (
          <div
            className="swipe-under"
            data-side={swipe.offset > 0 ? 'done' : 'tomorrow'}
            data-ready={Math.abs(swipe.ratio) >= 1 || undefined}
            aria-hidden="true"
          >
            {swipe.offset > 0 ? m.swipe_done() : m.swipe_tomorrow()}
          </div>
        )}
        <div
          className="todo-content"
          style={
            swipe.offset === 0 ? undefined : { transform: `translateX(${String(swipe.offset)}px)` }
          }
        >
          <Checkbox
            className="todo-check"
            isSelected={item.done}
            onChange={() => void toggleDone()}
            aria-label={m.todo_done_label({ text: item.text })}
          >
            <span className="box" />
          </Checkbox>
          <button type="button" className="todo-text" onClick={() => setEditing(true)}>
            <span className="todo-label">{shownText}</span>
            {recurring && (
              <span className="repeat-mark">
                <span aria-hidden="true">↻</span>
                <span className="visually-hidden">{`, ${m.todo_repeats()}`}</span>
              </span>
            )}
          </button>
          <MenuTrigger>
            <Button className="todo-menu-button" aria-label={m.todo_actions({ text: item.text })}>
              <Icon name="more" />
            </Button>
            <Popover className="popover" placement="bottom end">
              <Menu className="menu" onAction={onMenuAction}>
                <MenuItem id="edit" className="menu-item">
                  {m.todo_edit()}
                </MenuItem>
                <SubmenuTrigger>
                  <MenuItem id="move" className="menu-item">
                    {m.todo_move_to()}
                    <Icon name="chevronRight" />
                  </MenuItem>
                  <Popover className="popover" placement="end top">
                    <Menu className="menu" onAction={onMoveAction}>
                      <MenuItem id="today" className="menu-item">
                        {m.todo_move_today()}
                      </MenuItem>
                      <MenuItem id="tomorrow" className="menu-item">
                        {m.todo_move_tomorrow()}
                      </MenuItem>
                      <MenuItem id="nextWeek" className="menu-item">
                        {m.todo_move_next_week()}
                      </MenuItem>
                      {lists.length > 0 && <Separator className="menu-separator" />}
                      {lists.map(({ list }) => (
                        <MenuItem
                          key={list.id}
                          id={list.id}
                          className="menu-item"
                          // Repeating todos live on days only (FR-36).
                          isDisabled={
                            recurring || (place.kind === 'list' && place.listId === list.id)
                          }
                        >
                          {list.name}
                        </MenuItem>
                      ))}
                    </Menu>
                  </Popover>
                </SubmenuTrigger>
                <MenuItem id="up" className="menu-item" isDisabled={index === 0}>
                  {m.todo_move_up()}
                </MenuItem>
                <MenuItem id="down" className="menu-item" isDisabled={index >= count - 1}>
                  {m.todo_move_down()}
                </MenuItem>
                <MenuItem id="repeat" className="menu-item" isDisabled={place.kind === 'list'}>
                  {m.todo_repeat()}
                </MenuItem>
                <Separator className="menu-separator" />
                <MenuItem id="delete" className="menu-item" data-danger>
                  {m.todo_delete()}
                </MenuItem>
              </Menu>
            </Popover>
          </MenuTrigger>
        </div>
      </li>
    </>
  );
}
