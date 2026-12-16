import { useEffect } from 'react';
import { Button } from 'react-aria-components';
import { m } from '../paraglide/messages.js';

export interface ToastMessage {
  readonly text: string;
  /** Shows an Undo button (FR-15). */
  readonly undo: boolean;
  /** Changes for every new toast, so the timer restarts. */
  readonly id: number;
}

/** How long a toast stays: about 5 seconds (FR-15). */
const TOAST_MS = 5000;

/**
 * A short message at the bottom of the screen, with Undo after a delete.
 * Screen readers hear the same message through the app's live region.
 */
export function Toast({
  message,
  onUndo,
  onDismiss,
}: {
  readonly message: ToastMessage | null;
  readonly onUndo: () => void;
  readonly onDismiss: () => void;
}) {
  useEffect(() => {
    if (message === null) return;
    const timer = window.setTimeout(onDismiss, TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [message, onDismiss]);

  if (message === null) return null;
  return (
    <div className="toast">
      <span className="toast-text">{message.text}</span>
      {message.undo && (
        <Button
          onPress={() => {
            onUndo();
            onDismiss();
          }}
        >
          {m.undo()}
        </Button>
      )}
    </div>
  );
}
