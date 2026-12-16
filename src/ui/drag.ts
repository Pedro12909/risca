// Drag and drop (FR-40, FR-41, FR-43) with dnd-kit. While dragging, a line
// shows where the todo will land; on drop, one planner command moves it.
// Everything here is also possible with the Move to menu (NFR-31).

import {
  pointerWithin,
  useDraggable,
  useDroppable,
  type CollisionDetection,
  type DragEndEvent,
  type DragMoveEvent,
} from '@dnd-kit/core';
import { createContext, useCallback, useContext } from 'react';
import type { Item, ListColumn } from '../domain/columns';
import type { TodoPlace } from '../domain/records';
import { placeKey } from './placeKey';

/** What is being dragged: a todo, or a list on the shelf (FR-24). */
export type Dragged =
  | {
      readonly kind: 'todo';
      readonly item: Item;
      readonly place: TodoPlace;
      readonly index: number;
    }
  | { readonly kind: 'list'; readonly column: ListColumn; readonly index: number };

/** Where a dragged todo would land: a column, and a position among its items. */
export interface DropTarget {
  readonly place: TodoPlace;
  /** Position in the column as shown, counting the dragged todo if it is there. */
  readonly index: number;
}

/** Data attached to each droppable. */
export type DropData =
  | { readonly kind: 'row'; readonly place: TodoPlace; readonly index: number }
  | { readonly kind: 'column'; readonly place: TodoPlace; readonly count: number };

function isObjectWithKind(value: unknown): value is { readonly kind: unknown } {
  return typeof value === 'object' && value !== null && 'kind' in value;
}

export function isDragged(value: unknown): value is Dragged {
  return isObjectWithKind(value) && (value.kind === 'todo' || value.kind === 'list');
}

export function isDropData(value: unknown): value is DropData {
  return isObjectWithKind(value) && (value.kind === 'row' || value.kind === 'column');
}

interface DragState {
  readonly dragged: Dragged | null;
  readonly target: DropTarget | null;
}

export const DragStateContext = createContext<DragState>({ dragged: null, target: null });

export function useDragState(): DragState {
  return useContext(DragStateContext);
}

/** How close to the week's edge the pointer must be to scroll it by a day (FR-41). */
export const EDGE_PX = 48;
export const EDGE_DELAY_MS = 700;

/** Prefer the todo row under the pointer over the column around it. */
export const collisionDetection: CollisionDetection = (args) => {
  const hits = pointerWithin(args);
  const row = hits.find((hit) => String(hit.id).startsWith('row:'));
  return row ? [row] : hits;
};

/** The pointer's current position, from where the drag started plus how far it moved. */
export function pointerOf(event: DragMoveEvent | DragEndEvent): { x: number; y: number } | null {
  const start = event.activatorEvent;
  let x: number | undefined;
  let y: number | undefined;
  if (start instanceof MouseEvent) {
    x = start.clientX;
    y = start.clientY;
  } else if (typeof TouchEvent !== 'undefined' && start instanceof TouchEvent) {
    x = start.touches[0]?.clientX;
    y = start.touches[0]?.clientY;
  }
  if (x === undefined || y === undefined) return null;
  return { x: x + event.delta.x, y: y + event.delta.y };
}

export function canDrop(dragged: Dragged, place: TodoPlace): boolean {
  // Repeating todos live on days only (FR-36).
  return dragged.kind === 'todo' && !(place.kind === 'list' && dragged.item.seriesId !== undefined);
}

/** Makes a todo row draggable, and a drop position for others. */
export function useTodoDrag(item: Item, place: TodoPlace, index: number, disabled: boolean) {
  const data: Dragged = { kind: 'todo', item, place, index };
  const drag = useDraggable({ id: `todo:${item.key}`, data, disabled });
  const drop = useDroppable({
    id: `row:${item.key}`,
    data: { kind: 'row', place, index } satisfies DropData,
  });
  const { setNodeRef: setDragRef } = drag;
  const { setNodeRef: setDropRef } = drop;
  const ref = useCallback(
    (element: HTMLLIElement | null) => {
      setDragRef(element);
      setDropRef(element);
    },
    [setDragRef, setDropRef],
  );
  return {
    ref,
    // Only the pointer listeners: the row is not itself a button. Keyboard
    // and screen-reader users move todos with the menu (NFR-31).
    ...drag.listeners,
    'data-dragging': drag.isDragging || undefined,
  };
}

/** Makes a whole column a drop zone, for dropping below its last todo or into an empty one. */
export function useColumnDrop(place: TodoPlace, count: number) {
  const drop = useDroppable({
    id: `column:${placeKey(place)}`,
    data: { kind: 'column', place, count } satisfies DropData,
  });
  return drop.setNodeRef;
}

/** Makes a list's header the handle for dragging the list along the shelf (FR-24). */
export function useListDrag(column: ListColumn, index: number) {
  const drag = useDraggable({
    id: `list:${column.list.id}`,
    data: { kind: 'list', column, index } satisfies Dragged,
  });
  return {
    ref: drag.setNodeRef,
    ...drag.listeners,
    'data-dragging': drag.isDragging || undefined,
  };
}

/** True if the line showing where a todo will land belongs at `index` in `place`. */
export function isDropLineAt(target: DropTarget | null, place: TodoPlace, index: number): boolean {
  return target !== null && placeKey(target.place) === placeKey(place) && target.index === index;
}
