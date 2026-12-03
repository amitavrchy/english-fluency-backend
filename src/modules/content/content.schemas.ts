import { z } from 'zod';
import type { CefrLevel, ContentType } from '../../generated/prisma/enums.js';

/**
 * Shapes of the JSON documents stored in `content_items.data`, one per content type.
 * They mirror what the web app renders (english-fluency-frontend/src/lib/api/types.ts).
 * Validation is deliberately strict on the fields the app needs and lenient on extras,
 * so editors can add optional fields without a backend release.
 */
const level = z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
const text = z.string().trim().min(1);

const missionStep = z.looseObject({
  id: text,
  kind: z.enum(['phrases', 'rehearse', 'fixes', 'shadow', 'words', 'prompt', 'grammar', 'story']),
  title: text,
  bnTitle: text,
  minutes: z.number().int().positive().max(60),
  href: z.string().startsWith('/'),
});

export const contentSchemas = {
  MISSION: z.looseObject({
    id: text,
    title: text,
    bnTitle: text,
    forWhom: text,
    dateQuestion: text,
    steps: z.array(missionStep).min(1),
    wordIds: z.array(z.string()).default([]),
  }),
  PHRASE: z.looseObject({
    id: text,
    bn: text,
    roman: z.array(z.string()).default([]),
    situation: text,
    missionIds: z.array(z.string()).default([]),
    variants: z
      .array(
        z.looseObject({
          en: text,
          register: z.enum(['casual', 'polite', 'formal']),
          note: z.string().optional(),
        }),
      )
      .min(1),
    level: level.optional(),
  }),
  REHEARSAL: z.looseObject({
    id: text,
    missionId: text,
    title: text,
    bnTitle: text,
    partner: z.looseObject({ name: text, role: text }),
    minutes: z.number().positive().max(60),
    lines: z
      .array(
        z.looseObject({
          speaker: z.enum(['them', 'you']),
          en: text,
          bn: z.string().optional(),
          hints: z.array(z.string()).optional(),
          seconds: z.number().positive().optional(),
        }),
      )
      .min(2),
    level: level.optional(),
  }),
  FIX: z.looseObject({
    id: text,
    wrong: text,
    right: text,
    bnWhy: text,
    category: z.enum(['office', 'daily', 'introductions', 'grammar']),
    level: level.optional(),
  }),
  STORY: z.looseObject({
    id: text,
    title: text,
    bnTitle: text,
    blurb: z.string(),
    level,
    minutes: z.number().positive(),
    missionId: z.string().optional(),
    paragraphs: z.array(text).min(1),
    series: z
      .looseObject({ id: text, title: text, bnTitle: text, chapter: z.number().int().positive() })
      .optional(),
  }),
  STORY_SERIES: z.looseObject({
    id: text,
    title: text,
    bnTitle: text,
    blurb: z.string(),
    level,
    theme: text,
    storyIds: z.array(z.string()).min(1),
    wordCount: z.number().int().nonnegative(),
  }),
  SOUND_PAIR: z.looseObject({
    id: text,
    contrast: text,
    a: text,
    b: text,
    bnTip: text,
    level: level.optional(),
  }),
  GRAMMAR_LESSON: z.looseObject({
    slug: text,
    title: text,
    bnTitle: text,
    level,
    intro: text,
    rules: z.array(z.looseObject({ en: text, bn: z.string() })).min(1),
    examples: z.array(z.looseObject({ en: text, bn: z.string() })).min(1),
    mistakes: z.array(z.looseObject({ wrong: text, right: text, bnWhy: z.string() })).default([]),
    quiz: z
      .array(z.looseObject({ prompt: text, options: z.array(text).min(2), answer: text }))
      .default([])
      .refine((quiz) => quiz.every((q) => q.options.includes(q.answer)), {
        message: 'Every quiz answer must be one of its options',
      }),
  }),
  PLACEMENT: z.looseObject({
    bands: z.array(
      z.looseObject({
        from: z.number().int(),
        to: z.number().int(),
        words: z.array(z.string()).min(1),
      }),
    ),
    pseudo: z.array(z.string()),
  }),
} satisfies Record<ContentType, z.ZodType>;

/** URL segment ↔ enum, e.g. `/admin/content/sound-pairs` → SOUND_PAIR. */
export const CONTENT_TYPE_PATHS: Record<string, ContentType> = {
  missions: 'MISSION',
  phrases: 'PHRASE',
  rehearsals: 'REHEARSAL',
  fixes: 'FIX',
  stories: 'STORY',
  'story-series': 'STORY_SERIES',
  'sound-pairs': 'SOUND_PAIR',
  'grammar-lessons': 'GRAMMAR_LESSON',
  placement: 'PLACEMENT',
};

type Doc = Record<string, unknown>;
const str = (value: unknown) => (typeof value === 'string' ? value : '');

/** The stable id inside a document: `id` for most types, `slug` for grammar lessons. */
export function slugOf(type: ContentType, data: Doc): string {
  if (type === 'PLACEMENT') return 'default';
  return str(type === 'GRAMMAR_LESSON' ? data.slug : data.id);
}

/** Short label shown in admin lists. */
export function titleOf(type: ContentType, data: Doc): string {
  switch (type) {
    case 'PHRASE':
      return str(data.bn);
    case 'FIX':
      return str(data.wrong);
    case 'SOUND_PAIR':
      return `${str(data.a)} / ${str(data.b)}`;
    case 'PLACEMENT':
      return 'Placement test';
    default:
      return str(data.title) || slugOf(type, data);
  }
}

export function levelOf(data: Doc): CefrLevel | null {
  const value = data.level;
  return typeof value === 'string' && level.safeParse(value).success ? (value as CefrLevel) : null;
}
