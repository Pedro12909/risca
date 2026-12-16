import type { Operation } from './operations';

/** The most steps kept; older ones are forgotten. */
export const HISTORY_LIMIT = 200;

/** One undoable step: the operations that reverse it, and what it was. */
interface Step<D> {
  readonly operations: readonly Operation[];
  readonly description: D;
}

/**
 * Undo and redo for the session (FR-50, FR-51, ADR-006): two stacks of steps,
 * kept in memory only, so they are cleared on reload.
 *
 * `D` describes a step, for example "completed Buy milk", so the UI can
 * announce what was undone (NFR-32).
 *
 * `applyOperations` is `apply` with its context filled in. Calls must not
 * overlap; the planner runs them one at a time.
 */
export class History<D> {
  private undoStack: Step<D>[] = [];
  private redoStack: Step<D>[] = [];

  constructor(
    private readonly applyOperations: (ops: readonly Operation[]) => Promise<Operation[]>,
  ) {}

  get canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  get canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  /** Applies a new user action. It can be undone, and it clears the redo stack. */
  async perform(operations: readonly Operation[], description: D): Promise<void> {
    if (operations.length === 0) return;
    const inverse = await this.applyOperations(operations);
    this.undoStack = [...this.undoStack, { operations: inverse, description }].slice(
      -HISTORY_LIMIT,
    );
    this.redoStack = [];
  }

  /** Reverses the last action. Returns its description, or undefined if there is nothing to undo. */
  async undo(): Promise<D | undefined> {
    const step = this.undoStack.at(-1);
    if (step === undefined) return undefined;
    // Only drop the step once it applied, so a failed undo can be retried.
    const redo = await this.applyOperations(step.operations);
    this.undoStack = this.undoStack.slice(0, -1);
    this.redoStack = [...this.redoStack, { operations: redo, description: step.description }];
    return step.description;
  }

  /** Repeats the last undone action. Returns its description, or undefined if there is nothing to redo. */
  async redo(): Promise<D | undefined> {
    const step = this.redoStack.at(-1);
    if (step === undefined) return undefined;
    const undo = await this.applyOperations(step.operations);
    this.redoStack = this.redoStack.slice(0, -1);
    this.undoStack = [...this.undoStack, { operations: undo, description: step.description }];
    return step.description;
  }
}
