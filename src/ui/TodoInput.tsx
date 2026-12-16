import { useId, useRef, useState } from 'react';
import { MAX_TEXT_LENGTH, textLength, truncateText } from '../domain/text';
import { m } from '../paraglide/messages.js';

/** The counter appears only near the limit (FR-10). */
const COUNTER_FROM = 120;

interface TodoInputProps {
  readonly initialText?: string;
  readonly label: string;
  /**
   * "add": Enter saves and clears for the next todo (FR-12).
   * "edit": Enter saves and closes (FR-13).
   */
  readonly mode: 'add' | 'edit';
  readonly onSave: (text: string) => void;
  /** Called when the input closes without saving. */
  readonly onClose: () => void;
  readonly className?: string;
}

/**
 * A one-line text input for a todo or list name. It never accepts more than
 * 140 characters (FR-10). Escape, or an empty value, cancels.
 */
export function TodoInput({
  initialText = '',
  label,
  mode,
  onSave,
  onClose,
  className,
}: TodoInputProps) {
  const [text, setText] = useState(initialText);
  const counterId = useId();
  // Set once the input has saved or cancelled, so the blur that follows
  // closing it does not save a second time.
  const finished = useRef(false);
  const length = textLength(text);

  const finish = (save: boolean) => {
    if (finished.current) return;
    finished.current = true;
    if (save && text.trim() !== '') onSave(text);
    else if (save && mode === 'edit') onSave('');
    onClose();
  };

  return (
    <div className={className ?? 'todo-input'}>
      <input
        // The input opens because the user asked to type, so focus it.
        autoFocus
        aria-label={label}
        aria-describedby={length >= COUNTER_FROM ? counterId : undefined}
        value={text}
        enterKeyHint={mode === 'add' ? 'next' : 'done'}
        onChange={(event) => setText(truncateText(event.target.value.replace(/[\r\n]/g, ' ')))}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            finished.current = true;
            onClose();
          } else if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (mode === 'add' && text.trim() !== '') {
              onSave(text);
              setText('');
            } else {
              finish(true);
            }
          }
        }}
        onBlur={() => finish(true)}
      />
      {length >= COUNTER_FROM && (
        <span id={counterId} className="counter">
          {m.char_counter({ count: length, max: MAX_TEXT_LENGTH })}
        </span>
      )}
    </div>
  );
}
