import { describe, expect, it } from 'vitest';
import { isCorrectAnswer, normalizeAnswer } from '../../src/modules/grammar/answer-checker.js';

describe('answer checker', () => {
  it('normalizes case, spacing, curly quotes and trailing punctuation', () => {
    expect(normalizeAnswer('  She  Doesn’t   know. ')).toBe("she doesn't know");
  });

  it('accepts any listed answer', () => {
    expect(isCorrectAnswer('Works', ['works'])).toBe(true);
    expect(isCorrectAnswer('is working', ['works', 'is working'])).toBe(true);
  });

  it('rejects wrong or empty answers', () => {
    expect(isCorrectAnswer('work', ['works'])).toBe(false);
    expect(isCorrectAnswer('   ', ['works'])).toBe(false);
  });
});
