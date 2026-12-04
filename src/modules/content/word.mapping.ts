import { z } from 'zod';
import type { CefrLevel, PartOfSpeech } from '../../generated/prisma/enums.js';

/** The word shape the web app renders (english-fluency-frontend `Word`). */
export const appWordSchema = z.looseObject({
  id: z.string().trim().min(1).max(160),
  lemma: z.string().trim().min(1).max(120),
  partOfSpeech: z.string().trim().min(1),
  level: z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']),
  ipa: z.string().nullable().optional(),
  banglaPronunciation: z.string().nullable().optional(),
  audioUrl: z.string().nullable().optional(),
  frequencyRank: z.number().int().nullable().optional(),
  bnLearnerNote: z.string().nullable().optional(),
  meanings: z
    .array(z.looseObject({ bnMeaning: z.string().trim().min(1), enDefinition: z.string().default('') }))
    .min(1),
  examples: z
    .array(z.looseObject({ en: z.string().min(1), bn: z.string().default(''), answer: z.string().min(1) }))
    .optional(),
  stress: z.string().optional(),
  chunks: z.array(z.looseObject({ en: z.string(), bn: z.string() })).optional(),
  bnHook: z.string().optional(),
  soundTrap: z.string().optional(),
  confusableWith: z.array(z.string()).optional(),
  compareNote: z.string().optional(),
  context: z.looseObject({ bn: z.string(), storyId: z.string() }).optional(),
});

export type AppWord = z.infer<typeof appWordSchema>;

const POS: Record<string, PartOfSpeech> = {
  NOUN: 'NOUN',
  VERB: 'VERB',
  ADJECTIVE: 'ADJECTIVE',
  ADVERB: 'ADVERB',
  PRONOUN: 'PRONOUN',
  PREPOSITION: 'PREPOSITION',
  CONJUNCTION: 'CONJUNCTION',
  INTERJECTION: 'INTERJECTION',
  DETERMINER: 'DETERMINER',
  PHRASAL_VERB: 'PHRASAL_VERB',
  IDIOM: 'IDIOM',
  PHRASE: 'PHRASE',
};

export const toPartOfSpeech = (value: string): PartOfSpeech => POS[value.toUpperCase()] ?? 'PHRASE';

const EXTRA_KEYS = ['stress', 'chunks', 'bnHook', 'soundTrap', 'confusableWith', 'compareNote', 'context'] as const;

/** App word → database rows (word, meanings, examples). */
export function appWordToDb(word: AppWord) {
  const extra: Record<string, unknown> = {};
  for (const key of EXTRA_KEYS) if (word[key] !== undefined) extra[key] = word[key];
  if (word.examples?.length) extra.exampleAnswers = word.examples.map((example) => example.answer);
  return {
    word: {
      id: word.id,
      lemma: word.lemma,
      partOfSpeech: toPartOfSpeech(word.partOfSpeech),
      level: word.level,
      ipa: word.ipa ?? null,
      banglaPronunciation: word.banglaPronunciation ?? null,
      audioUrl: word.audioUrl ?? null,
      frequencyRank: word.frequencyRank ?? null,
      bnLearnerNote: word.bnLearnerNote ?? null,
      extra: extra as object,
    },
    meanings: word.meanings.map((meaning, position) => ({
      position,
      bnMeaning: meaning.bnMeaning,
      enDefinition: meaning.enDefinition ?? '',
    })),
    examples: (word.examples ?? []).map((example) => ({ sentence: example.en, bnTranslation: example.bn })),
  };
}

export interface DbWordWithRelations {
  id: string;
  lemma: string;
  partOfSpeech: PartOfSpeech;
  level: CefrLevel;
  ipa: string | null;
  banglaPronunciation: string | null;
  audioUrl: string | null;
  frequencyRank: number | null;
  bnLearnerNote: string | null;
  extra: unknown;
  meanings: { id: string; position: number; bnMeaning: string; enDefinition: string }[];
  examples: { sentence: string; bnTranslation: string }[];
}

/** Database word → the shape the web app renders. */
export function dbWordToApp(word: DbWordWithRelations) {
  const extra = (word.extra && typeof word.extra === 'object' ? word.extra : {}) as Record<string, unknown>;
  const answers = Array.isArray(extra.exampleAnswers) ? (extra.exampleAnswers as string[]) : [];
  const { exampleAnswers: _answers, ...rest } = extra;
  return {
    id: word.id,
    lemma: word.lemma,
    partOfSpeech: word.partOfSpeech,
    level: word.level,
    ipa: word.ipa,
    banglaPronunciation: word.banglaPronunciation,
    audioUrl: word.audioUrl,
    frequencyRank: word.frequencyRank,
    bnLearnerNote: word.bnLearnerNote,
    meanings: [...word.meanings]
      .sort((a, b) => a.position - b.position)
      .map((meaning) => ({
        id: meaning.id,
        position: meaning.position,
        bnMeaning: meaning.bnMeaning,
        enDefinition: meaning.enDefinition,
      })),
    examples: word.examples.length
      ? word.examples.map((example, i) => ({
          en: example.sentence,
          bn: example.bnTranslation,
          answer: answers[i] ?? word.lemma,
        }))
      : undefined,
    ...rest,
  };
}
