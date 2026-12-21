import { pick, preview } from '../../common/utils/content-gating.js';
import type { ContentType } from '../../generated/prisma/enums.js';

type Doc = Record<string, unknown>;

/** Kept on every lock card so the app can render a titled, levelled card with a lock. */
const COMMON = ['id', 'slug', 'title', 'bnTitle', 'name', 'level', 'category'] as const;

/**
 * Lock cards are built from a whitelist, so the full content (story paragraphs, call lines,
 * English variants, fixes, quiz answers…) and any field editors add later never reach non-Pro readers.
 */
const KEEP: Record<ContentType, readonly string[]> = {
  MISSION: ['forWhom'],
  PHRASE: ['bn', 'situation', 'missionIds'],
  REHEARSAL: ['missionId', 'partner', 'minutes'],
  FIX: ['wrong'],
  STORY: ['minutes', 'missionId', 'series'],
  STORY_SERIES: ['theme', 'storyIds', 'wordCount'],
  SOUND_PAIR: ['contrast'],
  GRAMMAR_LESSON: [],
  PLACEMENT: [],
};

/** Teaser text, shortened, exposed as `preview` (and kept under its own name where the app expects it). */
const TEASER: Partial<Record<ContentType, string>> = {
  STORY: 'blurb',
  STORY_SERIES: 'blurb',
  GRAMMAR_LESSON: 'intro',
  MISSION: 'summary',
};

export function lockCard(type: ContentType, doc: Doc): Doc {
  const card = pick(doc, [...COMMON, ...KEEP[type]]);
  const teaserKey = TEASER[type];
  const teaser = teaserKey ? preview(doc[teaserKey]) : preview(doc.summary ?? doc.preview);
  if (teaser !== undefined) {
    card.preview = teaser;
    if (teaserKey) card[teaserKey] = teaser;
  }
  return card;
}

/** Locked words keep only what a word list row needs: no meanings, examples or memory hooks. */
export function lockedWord(word: Doc): Doc {
  return pick(word, ['id', 'lemma', 'word', 'partOfSpeech', 'pos', 'level', 'frequencyRank']);
}
