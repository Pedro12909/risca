import { useEffect, useRef } from 'react';

interface Shortcuts {
  /** Off while a dialog is open. */
  readonly enabled: boolean;
  readonly onNewTodo: () => void;
  readonly onMove: (days: number) => void;
  readonly onToday: () => void;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onHelp: () => void;
}

/** True when the key press belongs to something else: typing, or a focused control. */
function isForSomethingElse(target: EventTarget | null, key: string): boolean {
  if (!(target instanceof HTMLElement)) return false;
  // Shortcuts are inactive while typing (Keyboard shortcuts in the spec).
  if (target.isContentEditable || target.closest('input, textarea, select')) return true;
  // Menus, radio groups and dialogs use the arrow keys themselves.
  if (target.closest('[role="menu"], [role="radiogroup"], [role="dialog"], [role="listbox"]')) {
    return true;
  }
  // Space presses a focused button or checkbox; leave it to them.
  return key === ' ' && target.closest('button, a, [role="button"], [role="checkbox"]') !== null;
}

/** The global keyboard shortcuts from the spec's shortcut table. */
export function useShortcuts(shortcuts: Shortcuts): void {
  // Read the latest handlers without re-adding the listener on every render.
  const latest = useRef(shortcuts);
  useEffect(() => {
    latest.current = shortcuts;
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const current = latest.current;
      if (!current.enabled || event.defaultPrevented) return;
      if (isForSomethingElse(event.target, event.key)) return;

      const mod = event.metaKey || event.ctrlKey;
      if (mod && !event.altKey && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) current.onRedo();
        else current.onUndo();
        return;
      }
      if (mod || event.altKey) return;

      switch (event.key) {
        case ' ':
          event.preventDefault();
          current.onNewTodo();
          break;
        case 'ArrowLeft':
        case 'ArrowRight': {
          event.preventDefault();
          const step = event.shiftKey ? 7 : 1;
          current.onMove(event.key === 'ArrowLeft' ? -step : step);
          break;
        }
        case 't':
        case 'T':
          current.onToday();
          break;
        case '?':
          event.preventDefault();
          current.onHelp();
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
}
