import { useId, useRef, useState } from 'react';
import { MAX_TEXT_LENGTH, textLength, truncateText } from '../domain/text';
import { m } from '../paraglide/messages.js';

/** The counter appears only near the limit (FR-10). */
const COUNTER_FROM = 120;

/**
 * How typing ended, so the caller can save and decide where the cursor goes:
 * - "enter": Enter was pressed
 * - "next" and "previous": Tab or Shift+Tab, to the next or previous day or list
 * - "blur": the user clicked or tapped elsewhere
 * - "escape": cancelled; nothing should be saved
 */
export type InputExit = 'enter' | 'next' | 'previous' | 'blur' | 'escape';

interface TodoInputProps {
  readonly initialText?: string;
  readonly label: string;
  /**
   * "add": Enter with text saves and clears the field for the next todo,
   * which stays open (FR-12). Every other exit closes it.
   * "edit": every exit closes it.
   */
  readonly mode: 'add' | 'edit';
  /** Called with the text and how typing ended. */
  readonly onExit: (text: string, exit: InputExit) => void;
  readonly className?: string;
}

/**
 * A one-line text field for a todo or list name. It never accepts more than
 * 140 characters (FR-10). It has no focus box; the text cursor shows where
 * you are typing (docs/design.md).
 */
export function TodoInput({ initialText = '', label, mode, onExit, className }: TodoInputProps) {
  const [text, setText] = useState(initialText);
  const counterId = useId();
  // Set once the field has ended, so the blur that follows closing it does
  // not report a second exit.
  const ended = useRef(false);
  const length = textLength(text);

  const end = (exit: InputExit) => {
    if (ended.current) return;
    ended.current = true;
    onExit(text, exit);
  };

  return (
    <div className={className ?? 'todo-input'}>
      <input
        // The field opens because the user asked to type, so focus it.
        autoFocus
        aria-label={label}
        aria-describedby={length >= COUNTER_FROM ? counterId : undefined}
        value={text}
        enterKeyHint={mode === 'add' ? 'next' : 'done'}
        onChange={(event) => setText(truncateText(event.target.value.replace(/[\r\n]/g, ' ')))}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            end('escape');
          } else if (event.key === 'Tab') {
            event.preventDefault();
            end(event.shiftKey ? 'previous' : 'next');
          } else if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
            event.preventDefault();
            if (mode === 'add' && text.trim() !== '') {
              // Stay open on the next row for another todo.
              onExit(text, 'enter');
              setText('');
            } else {
              end('enter');
            }
          }
        }}
        onBlur={() => end('blur')}
      />
      {length >= COUNTER_FROM && (
        <span id={counterId} className="counter">
          {m.char_counter({ count: length, max: MAX_TEXT_LENGTH })}
        </span>
      )}
    </div>
  );
}
