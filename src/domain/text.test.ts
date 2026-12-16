import { describe, expect, it } from 'vitest';
import { isValidText, MAX_TEXT_LENGTH, normalizeText, textLength, truncateText } from './text';

const FAMILY = '👨‍👩‍👧'; // one visible character, five code points
const FLAG = '🇵🇹'; // one visible character, two code points

describe('textLength', () => {
  it('counts visible characters, not code units', () => {
    expect(textLength('milk')).toBe(4);
    expect(textLength(FAMILY)).toBe(1);
    expect(textLength(`buy ${FLAG} flag`)).toBe(10);
    expect(textLength('')).toBe(0);
  });
});

describe('truncateText', () => {
  it('keeps at most the given number of characters without splitting one', () => {
    expect(truncateText('abcdef', 3)).toBe('abc');
    expect(truncateText(`ab${FAMILY}cd`, 3)).toBe(`ab${FAMILY}`);
    expect(truncateText('short', 140)).toBe('short');
  });
});

describe('normalizeText', () => {
  it('joins lines with a space and trims', () => {
    expect(normalizeText('  buy\nmilk\r\nand eggs  ')).toBe('buy milk and eggs');
  });
});

describe('isValidText', () => {
  it('accepts 1 to 140 characters of tidy text', () => {
    expect(isValidText('a')).toBe(true);
    expect(isValidText('x'.repeat(MAX_TEXT_LENGTH))).toBe(true);
    expect(isValidText(FAMILY.repeat(MAX_TEXT_LENGTH))).toBe(true);
  });

  it.each([
    ['empty text', ''],
    ['only spaces', '   '],
    ['surrounding spaces', ' milk '],
    ['a line break', 'buy\nmilk'],
    ['141 characters', 'x'.repeat(MAX_TEXT_LENGTH + 1)],
  ])('rejects %s', (_, text) => {
    expect(isValidText(text)).toBe(false);
  });
});
