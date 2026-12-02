// Seeds a tiny PLACEHOLDER dataset so the API has something to return in development.
// Real content (thousands of words, audio, drills) is loaded by backend data pipelines
// (see docs/PLAN.md, "Content pipelines") and tracked in the content_imports table.
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.js';
import type { CefrLevel, PartOfSpeech } from '../src/generated/prisma/enums.js';

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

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
  collocations?: string[];
}

async function seedWords(): Promise<number> {
  const words = JSON.parse(
    readFileSync(new URL('./seed-data/words.sample.json', import.meta.url), 'utf8'),
  ) as SampleWord[];
  const list = await prisma.wordList.upsert({
    where: { slug: 'starter' },
    update: {},
    create: { slug: 'starter', title: 'Starter words', bnTitle: 'শুরুর শব্দ', status: 'PUBLISHED' },
  });

  let position = 0;
  for (const w of words) {
    const word = await prisma.word.upsert({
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
        relations: {
          create: (w.collocations ?? []).map((text) => ({ type: 'COLLOCATION' as const, text })),
        },
      },
    });
    await prisma.wordListItem.upsert({
      where: { listId_wordId: { listId: list.id, wordId: word.id } },
      update: {},
      create: { listId: list.id, wordId: word.id, position: position++ },
    });
  }
  return words.length;
}

async function seedSpeakingAndGrammar(): Promise<void> {
  await prisma.speakingPrompt.upsert({
    where: { id: 'seed-prompt-1' },
    update: {},
    create: {
      id: 'seed-prompt-1',
      prompt: 'Describe your daily routine. What do you do first in the morning?',
      bnPrompt: 'তোমার দৈনন্দিন রুটিন বর্ণনা করো। সকালে প্রথমে কী করো?',
      topic: 'daily-life',
      level: 'A2',
      prepSeconds: 15,
      speakSeconds: 45,
      usefulPhrases: [
        { en: 'First of all, ...', bn: 'প্রথমেই...' },
        { en: 'After that, ...', bn: 'এরপর...' },
      ],
      status: 'PUBLISHED',
    },
  });

  await prisma.speakingDrill.upsert({
    where: { slug: 'minimal-pairs-ship-sheep' },
    update: {},
    create: {
      slug: 'minimal-pairs-ship-sheep',
      type: 'MINIMAL_PAIRS',
      title: 'ship / sheep',
      bnTitle: 'ship / sheep (ছোট ও লম্বা i)',
      instructions: 'Say each pair slowly. Make the vowel in "sheep" longer.',
      level: 'A2',
      items: [
        { a: 'ship', b: 'sheep' },
        { a: 'live', b: 'leave' },
      ],
      status: 'PUBLISHED',
    },
  });

  const topic = await prisma.grammarTopic.upsert({
    where: { slug: 'present-simple' },
    update: {},
    create: {
      slug: 'present-simple',
      title: 'Present simple',
      bnTitle: 'Present Simple (সাধারণ বর্তমান)',
      level: 'A1',
      explanation: 'Use the present simple for habits and facts: *She works every day.*',
      bnExplanation:
        'অভ্যাস ও সাধারণ সত্য বোঝাতে: *She works every day.* (he/she/it-এর সাথে verb-এ s/es)',
      status: 'PUBLISHED',
    },
  });
  await prisma.grammarExercise.upsert({
    where: { id: 'seed-exercise-1' },
    update: {},
    create: {
      id: 'seed-exercise-1',
      topicId: topic.id,
      type: 'FILL_IN_THE_BLANK',
      prompt: 'She ____ (work) in a bank.',
      answers: ['works'],
      explanation: 'With he/she/it, add -s to the verb.',
      bnExplanation: 'he/she/it-এর সাথে verb-এর শেষে s বসে।',
    },
  });
}

async function main(): Promise<void> {
  const count = await seedWords();
  await seedSpeakingAndGrammar();
  console.log(`Seeded ${count} sample words, 1 prompt, 1 drill, 1 grammar topic.`);
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
