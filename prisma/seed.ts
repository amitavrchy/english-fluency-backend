// Seeds the database with all learning content.
//
// The content lives in prisma/seed-data/content/*.json, exported from the web app with
// `npm run content:export` in english-fluency-frontend. Every step is an idempotent upsert, so
// the seed can be re-run after content changes; rows edited in the admin panel are overwritten
// only when their id is in the export (use SEED_SKIP_EXISTING=true to keep admin edits).
//
// Without the content folder it falls back to the tiny placeholder sample.
import 'dotenv/config';
import { existsSync, readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import type { CefrLevel, ContentType, PartOfSpeech } from '../src/generated/prisma/enums.js';
import { contentSchemas, levelOf, slugOf, titleOf } from '../src/modules/content/content.schemas.js';
import { appWordSchema, appWordToDb } from '../src/modules/content/word.mapping.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

const contentDir = new URL('./seed-data/content/', import.meta.url);
const skipExisting = process.env.SEED_SKIP_EXISTING === 'true';

function readJson<T>(name: string): T {
  return JSON.parse(readFileSync(new URL(name, contentDir), 'utf8')) as T;
}

/** Runs `work` over `items` in parallel batches. */
async function inBatches<T>(items: T[], size: number, work: (item: T) => Promise<unknown>) {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map(work));
  }
}

async function seedWords(): Promise<number> {
  const words = readJson<unknown[]>('words.json').map((raw) => appWordSchema.parse(raw));
  let skipped = 0;
  await inBatches(words, 25, async (appWord) => {
    const { word, meanings, examples } = appWordToDb(appWord);
    const existing = await prisma.word.findUnique({ where: { id: word.id }, select: { id: true } });
    if (existing && skipExisting) return;
    // Another row may already own this lemma + part of speech (e.g. the old placeholder seed).
    const clash = await prisma.word.findUnique({
      where: { lemma_partOfSpeech: { lemma: word.lemma, partOfSpeech: word.partOfSpeech } },
      select: { id: true },
    });
    if (clash && clash.id !== word.id) {
      skipped++;
      return;
    }
    await prisma.$transaction([
      prisma.word.upsert({
        where: { id: word.id },
        update: { ...word, status: 'PUBLISHED' },
        create: { ...word, status: 'PUBLISHED' },
      }),
      prisma.wordMeaning.deleteMany({ where: { wordId: word.id } }),
      prisma.wordExample.deleteMany({ where: { wordId: word.id } }),
      prisma.wordMeaning.createMany({ data: meanings.map((m) => ({ ...m, wordId: word.id })) }),
      prisma.wordExample.createMany({
        data: examples.map((e) => ({ ...e, wordId: word.id, level: word.level })),
      }),
    ]);
  });
  if (skipped) console.warn(`  ${skipped} words skipped: lemma already used by another row`);
  return words.length - skipped;
}

interface AppShadowing {
  id: string;
  text: string;
  bnTranslation: string;
  ipa: string | null;
  audioUrl: string;
  durationMs: number;
  level: CefrLevel;
  topic: string | null;
}

interface AppPrompt {
  id: string;
  prompt: string;
  bnPrompt: string | null;
  topic: string | null;
  level: CefrLevel;
  prepSeconds: number;
  speakSeconds: number;
  usefulPhrases: { en: string; bn?: string }[];
}

async function seedSpeaking(): Promise<[number, number]> {
  const shadowing = readJson<AppShadowing[]>('shadowing.json');
  await inBatches(shadowing, 25, (s) => {
    const data = {
      text: s.text,
      bnTranslation: s.bnTranslation,
      ipa: s.ipa,
      audioUrl: s.audioUrl,
      durationMs: s.durationMs,
      level: s.level,
      topic: s.topic,
      status: 'PUBLISHED' as const,
    };
    return prisma.shadowingSentence.upsert({
      where: { id: s.id },
      update: skipExisting ? {} : data,
      create: { id: s.id, ...data },
    });
  });

  const prompts = readJson<AppPrompt[]>('prompts.json');
  await inBatches(prompts, 25, (p) => {
    const data = {
      prompt: p.prompt,
      bnPrompt: p.bnPrompt,
      topic: p.topic,
      level: p.level,
      prepSeconds: p.prepSeconds,
      speakSeconds: p.speakSeconds,
      usefulPhrases: p.usefulPhrases,
      status: 'PUBLISHED' as const,
    };
    return prisma.speakingPrompt.upsert({
      where: { id: p.id },
      update: skipExisting ? {} : data,
      create: { id: p.id, ...data },
    });
  });
  return [shadowing.length, prompts.length];
}

interface AppLesson {
  slug: string;
  title: string;
  bnTitle: string;
  level: CefrLevel;
  intro: string;
  rules: { en: string; bn: string }[];
  examples: { en: string; bn: string }[];
  quiz: { prompt: string; options: string[]; answer: string }[];
}

/** Grammar topics and their quiz questions for the classic /grammar API. */
async function seedGrammarTopics(): Promise<number> {
  const lessons = readJson<AppLesson[]>('grammar-lessons.json');
  let position = 0;
  for (const lesson of lessons) {
    const explanation = [
      ...lesson.rules.map((rule) => `- ${rule.en}`),
      '',
      ...lesson.examples.map((example) => `*${example.en}*`),
    ].join('\n');
    const bnExplanation = [lesson.intro, '', ...lesson.rules.map((rule) => `- ${rule.bn}`)].join('\n');
    const data = {
      title: lesson.title,
      bnTitle: lesson.bnTitle,
      level: lesson.level,
      position: position++,
      explanation,
      bnExplanation,
      status: 'PUBLISHED' as const,
    };
    const topic = await prisma.grammarTopic.upsert({
      where: { slug: lesson.slug },
      update: skipExisting ? {} : data,
      create: { slug: lesson.slug, ...data },
    });
    if (skipExisting) continue;
    await prisma.$transaction([
      prisma.grammarExercise.deleteMany({ where: { topicId: topic.id, attempts: { none: {} } } }),
      prisma.grammarExercise.createMany({
        data: lesson.quiz.map((question, i) => ({
          topicId: topic.id,
          type: 'MULTIPLE_CHOICE' as const,
          prompt: question.prompt,
          options: question.options,
          answers: [question.answer],
          position: i,
        })),
      }),
    ]);
  }
  return lessons.length;
}

const CONTENT_FILES: [ContentType, string][] = [
  ['MISSION', 'missions.json'],
  ['PHRASE', 'phrases.json'],
  ['REHEARSAL', 'rehearsals.json'],
  ['FIX', 'fixes.json'],
  ['STORY', 'stories.json'],
  ['STORY_SERIES', 'story-series.json'],
  ['SOUND_PAIR', 'sound-pairs.json'],
  ['GRAMMAR_LESSON', 'grammar-lessons.json'],
];

async function seedContentItems(): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  const all: [ContentType, Record<string, unknown>[]][] = CONTENT_FILES.map(([type, file]) => [
    type,
    readJson<Record<string, unknown>[]>(file),
  ]);
  all.push(['PLACEMENT', [readJson<Record<string, unknown>>('placement.json')]]);

  for (const [type, docs] of all) {
    const schema = contentSchemas[type];
    await inBatches(
      docs.map((doc, position) => ({ doc: schema.parse(doc), position })),
      50,
      ({ doc, position }) => {
        const slug = slugOf(type, doc);
        const fields = { title: titleOf(type, doc).slice(0, 300), level: levelOf(doc), position, data: doc as object };
        return prisma.contentItem.upsert({
          where: { type_slug: { type, slug } },
          update: skipExisting ? {} : fields,
          create: { type, slug, status: 'PUBLISHED', ...fields },
        });
      },
    );
    counts[type] = docs.length;
  }
  return counts;
}

// ── Placeholder sample (used only when the content export is missing) ──────────────────────────

interface SampleWord {
  lemma: string;
  partOfSpeech: PartOfSpeech;
  level: CefrLevel;
  ipa?: string;
  banglaPronunciation?: string;
  frequencyRank?: number;
  bnLearnerNote?: string;
  meanings: { bnMeaning: string; enDefinition: string }[];
  examples: { sentence: string; bnTranslation: string }[];
}

async function seedSample(): Promise<number> {
  const words = JSON.parse(
    readFileSync(new URL('./seed-data/words.sample.json', import.meta.url), 'utf8'),
  ) as SampleWord[];
  for (const w of words) {
    await prisma.word.upsert({
      where: { lemma_partOfSpeech: { lemma: w.lemma, partOfSpeech: w.partOfSpeech } },
      update: {},
      create: {
        lemma: w.lemma,
        partOfSpeech: w.partOfSpeech,
        level: w.level,
        ipa: w.ipa,
        banglaPronunciation: w.banglaPronunciation,
        frequencyRank: w.frequencyRank,
        bnLearnerNote: w.bnLearnerNote,
        status: 'PUBLISHED',
        meanings: { create: w.meanings.map((m, i) => ({ ...m, position: i })) },
        examples: { create: w.examples },
      },
    });
  }
  return words.length;
}

async function main(): Promise<void> {
  if (!existsSync(new URL('manifest.json', contentDir))) {
    const count = await seedSample();
    console.log(`No content export found; seeded ${count} sample words.`);
    console.log('Run `npm run content:export` in english-fluency-frontend for the full content.');
    return;
  }
  const started = Date.now();
  console.log('Seeding words…');
  const words = await seedWords();
  console.log('Seeding shadowing and prompts…');
  const [shadowing, prompts] = await seedSpeaking();
  console.log('Seeding grammar topics…');
  const grammar = await seedGrammarTopics();
  console.log('Seeding missions, phrases, practice calls, fixes, stories, sound pairs, lessons…');
  const content = await seedContentItems();
  console.table({ words, shadowing, prompts, grammarTopics: grammar, ...content });
  console.log(`Done in ${Math.round((Date.now() - started) / 1000)}s.`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
