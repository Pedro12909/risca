/** The longest a todo or list name can be, in characters (FR-10). */
export const MAX_TEXT_LENGTH = 140;

const segmenter = new Intl.Segmenter();

/**
 * Length as a person counts it: one per visible character, so an emoji made
 * of several code points, such as a family or a flag, counts once.
 */
export function textLength(text: string): number {
  let count = 0;
  for (const _ of segmenter.segment(text)) count++;
  return count;
}

/** The first `max` characters of `text`, never splitting a character. */
export function truncateText(text: string, max = MAX_TEXT_LENGTH): string {
  let result = '';
  let count = 0;
  for (const { segment } of segmenter.segment(text)) {
    if (count === max) break;
    result += segment;
    count++;
  }
  return result;
}

/**
 * Tidies text typed by the user: line breaks become spaces, because a todo
 * is one line (FR-11), and surrounding spaces are removed.
 */
export function normalizeText(text: string): string {
  return text.replace(/[\r\n]+/g, ' ').trim();
}

/** True if `text` can be stored as a todo or list name: tidy, 1 to 140 characters. */
export function isValidText(text: string): boolean {
  const length = textLength(text);
  return normalizeText(text) === text && length >= 1 && length <= MAX_TEXT_LENGTH;
}
