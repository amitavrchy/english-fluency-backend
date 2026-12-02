/**
 * Rule-based answer checking for grammar exercises (no AI): answers are normalized
 * (case, surrounding/duplicate whitespace, trailing sentence punctuation, curly quotes)
 * and compared against the list of accepted answers.
 */
export function normalizeAnswer(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?]+$/, '')
    .trim();
}

export function isCorrectAnswer(answer: string, accepted: readonly string[]): boolean {
  const given = normalizeAnswer(answer);
  if (!given) return false;
  return accepted.some((candidate) => normalizeAnswer(candidate) === given);
}
