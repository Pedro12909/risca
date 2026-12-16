import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragMoveEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { tick } from '../platform/haptics';
import { useApp } from './context';
import {
  canDrop,
  collisionDetection,
  DragStateContext,
  EDGE_DELAY_MS,
  EDGE_PX,
  isDragged,
  isDropData,
  pointerOf,
  type Dragged,
  type DropTarget,
} from './drag';
import { placeKey } from './placeKey';

interface DragLayerProps {
  /** Shifts the visible days, for dragging past the edge of the week (FR-41). */
  readonly onEdge: (days: number) => void;
  readonly children: ReactNode;
}

/** Wraps the app's columns so todos and lists can be dragged. */
export function DragLayer({ onEdge, children }: DragLayerProps) {
  const { planner, perform, lists } = useApp();
  const [dragged, setDragged] = useState<Dragged | null>(null);
  const [target, setTarget] = useState<DropTarget | null>(null);
  const edgeTimer = useRef<number | null>(null);
  const edgeSide = useRef<-1 | 0 | 1>(0);

  const sensors = useSensors(
    // A mouse drag starts after a small move, so clicks still work.
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    // On touch, a long press starts a drag, so scrolling and swiping still work (FR-43).
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 8 } }),
  );

  const stopEdgeScroll = useCallback(() => {
    if (edgeTimer.current !== null) window.clearInterval(edgeTimer.current);
    edgeTimer.current = null;
    edgeSide.current = 0;
  }, []);

  const onDragStart = (event: DragStartEvent) => {
    const data: unknown = event.active.data.current;
    if (!isDragged(data)) return;
    setDragged(data);
    tick();
  };

  const onDragMove = (event: DragMoveEvent) => {
    if (dragged === null) return;
    const pointer = pointerOf(event);

    // Where it would land.
    const over: unknown = event.over?.data.current;
    if (!isDropData(over) || pointer === null || !canDrop(dragged, over.place)) {
      setTarget(null);
    } else if (over.kind === 'column') {
      setTarget({ place: over.place, index: over.count });
    } else {
      const rect = event.over?.rect;
      const below = rect !== undefined && pointer.y > rect.top + rect.height / 2;
      setTarget({ place: over.place, index: over.index + (below ? 1 : 0) });
    }

    // Near the left or right edge of the window, step the days (FR-41).
    const side: -1 | 0 | 1 =
      dragged.kind !== 'todo' || pointer === null
        ? 0
        : pointer.x < EDGE_PX
          ? -1
          : pointer.x > window.innerWidth - EDGE_PX
            ? 1
            : 0;
    if (side !== edgeSide.current) {
      stopEdgeScroll();
      edgeSide.current = side;
      if (side !== 0) edgeTimer.current = window.setInterval(() => onEdge(side), EDGE_DELAY_MS);
    }
  };

  const onDragEnd = (event: DragEndEvent) => {
    stopEdgeScroll();
    const current = dragged;
    const drop = target;
    setDragged(null);
    setTarget(null);
    if (current === null) return;

    if (current.kind === 'list') {
      const over: unknown = event.over?.data.current;
      if (!isDropData(over) || over.place.kind !== 'list') return;
      const overListId = over.place.listId;
      const toIndex = lists.findIndex((column) => column.list.id === overListId);
      if (toIndex < 0 || overListId === current.column.list.id) return;
      void perform({ action: 'moveList', text: current.column.list.name }, () =>
        planner.moveList(current.column.list.id, toIndex),
      );
      return;
    }

    if (drop === null) return;
    // The planner counts positions without the dragged todo.
    const sameColumn = placeKey(drop.place) === placeKey(current.place);
    const index = sameColumn && current.index < drop.index ? drop.index - 1 : drop.index;
    if (sameColumn && index === current.index) return;
    void perform({ action: 'moveTodo', text: current.item.text }, () =>
      planner.moveTodo(current.item.ref, drop.place, index),
    );
  };

  const onDragCancel = () => {
    stopEdgeScroll();
    setDragged(null);
    setTarget(null);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={onDragStart}
      onDragMove={onDragMove}
      onDragEnd={onDragEnd}
      onDragCancel={onDragCancel}
    >
      <DragStateContext value={{ dragged, target }}>{children}</DragStateContext>
      <DragOverlay dropAnimation={null}>
        {dragged !== null && (
          <div className="drag-overlay">
            {dragged.kind === 'todo' ? dragged.item.text : dragged.column.list.name}
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
