import { createContext, useContext } from 'react';
import type { Item, ListColumn } from '../domain/columns';
import type { LocalDate } from '../domain/localDate';
import type { ActionDescription, ActionKind, Planner, RecurringScope } from '../domain/planner';
import type { SettingValues } from '../domain/records';
import type { Repository } from '../domain/repository';
import { m } from '../paraglide/messages.js';

/** What a scope question is about; each gets its own title (FR-35). */
export type ScopeQuestion = 'edit' | 'delete' | 'repeat';

export interface AppContextValue {
  readonly planner: Planner;
  readonly repository: Repository;
  readonly today: LocalDate;
  readonly settings: SettingValues;
  /** Every list, for the Move to menu. */
  readonly lists: readonly ListColumn[];

  /**
   * Runs a planner command, then announces it to screen readers (NFR-32).
   * With `toast`, it also shows an Undo toast (FR-15). Errors are shown,
   * never thrown.
   */
  readonly perform: (
    description: ActionDescription,
    command: () => Promise<unknown>,
    options?: { readonly toast?: boolean },
  ) => Promise<void>;
  readonly undo: () => void;
  readonly redo: () => void;

  /** Asks which occurrences of a repeating todo a change is for; null if cancelled. */
  readonly askScope: (question: ScopeQuestion) => Promise<RecurringScope | null>;
  /** Opens the Repeat dialog for a todo. */
  readonly openRepeat: (item: Item) => void;

  /** The column whose "add a todo" input is open, by column key. */
  readonly adding: string | null;
  readonly setAdding: (columnKey: string | null) => void;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (value === null) throw new Error('useApp must be used inside <AppContext>');
  return value;
}

const DESCRIBE: Record<ActionKind, (inputs: { text: string }) => string> = {
  addTodo: m.did_addTodo,
  editTodo: m.did_editTodo,
  completeTodo: m.did_completeTodo,
  uncompleteTodo: m.did_uncompleteTodo,
  deleteTodo: m.did_deleteTodo,
  moveTodo: m.did_moveTodo,
  repeatTodo: m.did_repeatTodo,
  addList: m.did_addList,
  renameList: m.did_renameList,
  deleteList: m.did_deleteList,
  moveList: m.did_moveList,
};

/** "Completed “Buy milk”" */
export function describe(description: ActionDescription): string {
  return DESCRIBE[description.action]({ text: description.text });
}
