import { useRef, useState, type PointerEvent } from 'react';

/** A todo swipe only acts past this share of the row's width (FR-43). */
const ROW_THRESHOLD = 0.4;
/** A page swipe (to change day) needs at least this many pixels. */
const PAGE_THRESHOLD_PX = 60;
/** Movement below this is a tap, not a swipe. */
const START_PX = 10;

interface Track {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  /** Decided once the finger has moved: sideways is a swipe, up or down is a scroll. */
  horizontal: boolean | null;
}

function begin(event: PointerEvent): Track | null {
  // Swipes are for touch; mouse and pen users have the buttons and menus.
  if (event.pointerType !== 'touch') return null;
  return { id: event.pointerId, x: event.clientX, y: event.clientY, horizontal: null };
}

/** Updates the direction once the finger has moved enough; returns the sideways distance if horizontal. */
function follow(track: Track | null, event: PointerEvent): number | null {
  if (track === null || track.id !== event.pointerId) return null;
  const dx = event.clientX - track.x;
  const dy = event.clientY - track.y;
  if (track.horizontal === null && Math.hypot(dx, dy) > START_PX) {
    track.horizontal = Math.abs(dx) > Math.abs(dy) * 1.5;
  }
  return track.horizontal === true ? dx : null;
}

/**
 * Swiping a todo row sideways (FR-43): returns how far the row has moved,
 * for drawing it, and calls the action when released past 40% of its width.
 */
export function useRowSwipe(options: {
  readonly enabled: boolean;
  readonly onSwipeRight: () => void;
  readonly onSwipeLeft: () => void;
}) {
  const track = useRef<Track | null>(null);
  const [offset, setOffset] = useState(0);
  const [width, setWidth] = useState(1);

  if (!options.enabled) return { offset: 0, ratio: 0, handlers: {} };

  const reset = () => {
    track.current = null;
    setOffset(0);
  };

  return {
    offset,
    /** How far along the threshold the swipe is, from -1 to 1. */
    ratio: Math.max(-1, Math.min(1, offset / (width * ROW_THRESHOLD))),
    handlers: {
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        track.current = begin(event);
        setWidth(event.currentTarget.getBoundingClientRect().width || 1);
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        const dx = follow(track.current, event);
        if (dx !== null) {
          // This swipe is the row's; the day behind it must not change.
          event.stopPropagation();
          setOffset(dx);
        }
      },
      onPointerUp: (event: PointerEvent<HTMLElement>) => {
        const dx = follow(track.current, event);
        if (dx !== null) {
          event.stopPropagation();
          if (dx > width * ROW_THRESHOLD) options.onSwipeRight();
          else if (dx < -width * ROW_THRESHOLD) options.onSwipeLeft();
        }
        reset();
      },
      onPointerCancel: reset,
    },
  };
}

/**
 * Swiping the page sideways to change day (FR-60). Swipes that start on a
 * todo belong to the todo, not the page (FR-43).
 */
export function usePageSwipe(onSwipe: (direction: -1 | 1) => void) {
  const track = useRef<Track | null>(null);
  return {
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      const startsOnTodo =
        event.target instanceof Element && event.target.closest('.todo') !== null;
      track.current = startsOnTodo ? null : begin(event);
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      follow(track.current, event);
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      const dx = follow(track.current, event);
      track.current = null;
      if (dx === null || Math.abs(dx) < PAGE_THRESHOLD_PX) return;
      // Swiping left reveals the next day, like turning a page.
      onSwipe(dx < 0 ? 1 : -1);
    },
    onPointerCancel: () => {
      track.current = null;
    },
  };
}
