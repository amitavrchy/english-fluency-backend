import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { contentSchemas } from '../src/modules/content/content.schemas.js';
import { appWordSchema } from '../src/modules/content/word.mapping.js';

const dir = join(process.cwd(), 'prisma/seed-data/content');
const load = (name: string): unknown[] =>
  JSON.parse(readFileSync(join(dir, name), 'utf8')) as unknown[];

function assertUnique<T>(items: T[], keyFn: (x: T) => string, label: string): void {
  const seen = new Set<string>();
  const dups: string[] = [];
  for (const item of items) {
    const k = keyFn(item);
    if (seen.has(k)) dups.push(k);
    seen.add(k);
  }
  if (dups.length) {
    throw new Error(`Duplicate keys in ${label}: ${dups.slice(0, 10).join(', ')} (total ${String(dups.length)})`);
  }
}

const rawWords = load('words.json');
const words = rawWords.map((w, i) => {
  try {
    return appWordSchema.parse(w);
  } catch (cause) {
    throw new Error(`Invalid word at index ${String(i)}`, { cause });
  }
});
assertUnique(words, (w) => w.id, 'words.id');
assertUnique(words, (w) => `${w.lemma.toLowerCase()}::${w.partOfSpeech.toUpperCase()}`, 'words.(lemma,pos)');

const stories = load('stories.json').map((x, i) => {
  try {
    return contentSchemas.STORY.parse(x);
  } catch (cause) {
    throw new Error(`Invalid story at index ${String(i)}`, { cause });
  }
});
assertUnique(stories, (x) => x.id, 'stories.json');

const series = load('story-series.json').map((x, i) => {
  try {
    return contentSchemas.STORY_SERIES.parse(x);
  } catch (cause) {
    throw new Error(`Invalid story-series at index ${String(i)}`, { cause });
  }
});
assertUnique(series, (x) => x.id, 'story-series.json');

const missions = load('missions.json').map((x, i) => {
  try {
    return contentSchemas.MISSION.parse(x);
  } catch (cause) {
    throw new Error(`Invalid mission at index ${String(i)}`, { cause });
  }
});
assertUnique(missions, (x) => x.id, 'missions.json');

const phrases = load('phrases.json').map((x, i) => {
  try {
    return contentSchemas.PHRASE.parse(x);
  } catch (cause) {
    throw new Error(`Invalid phrase at index ${String(i)}`, { cause });
  }
});
assertUnique(phrases, (x) => x.id, 'phrases.json');

const rehearsals = load('rehearsals.json').map((x, i) => {
  try {
    return contentSchemas.REHEARSAL.parse(x);
  } catch (cause) {
    throw new Error(`Invalid rehearsal at index ${String(i)}`, { cause });
  }
});
assertUnique(rehearsals, (x) => x.id, 'rehearsals.json');

const fixes = load('fixes.json').map((x, i) => {
  try {
    return contentSchemas.FIX.parse(x);
  } catch (cause) {
    throw new Error(`Invalid fix at index ${String(i)}`, { cause });
  }
});
assertUnique(fixes, (x) => x.id, 'fixes.json');

const soundPairs = load('sound-pairs.json').map((x, i) => {
  try {
    return contentSchemas.SOUND_PAIR.parse(x);
  } catch (cause) {
    throw new Error(`Invalid sound-pair at index ${String(i)}`, { cause });
  }
});
assertUnique(soundPairs, (x) => x.id, 'sound-pairs.json');

const grammarLessons = load('grammar-lessons.json').map((x, i) => {
  try {
    return contentSchemas.GRAMMAR_LESSON.parse(x);
  } catch (cause) {
    throw new Error(`Invalid grammar-lesson at index ${String(i)}`, { cause });
  }
});
assertUnique(grammarLessons, (x) => x.slug, 'grammar-lessons.json');

interface IdRow { id: string; }
interface SlugRow { slug: string; }
const prompts = load('prompts.json') as IdRow[];
assertUnique(prompts, (x) => x.id, 'prompts.json');
const shadowing = load('shadowing.json') as IdRow[];
assertUnique(shadowing, (x) => x.id, 'shadowing.json');
const grammarTopics = load('grammar-topics.json') as SlugRow[];
assertUnique(grammarTopics, (x) => x.slug, 'grammar-topics.json');

console.log('ALL SEED DATA VALIDATED SUCCESSFULLY:', {
  words: words.length,
  stories: stories.length,
  phrases: phrases.length,
  phrasesC1: phrases.filter((p) => p.level === 'C1').length,
  phrasesC2: phrases.filter((p) => p.level === 'C2').length,
  missions: missions.length,
  fixes: fixes.length,
  prompts: prompts.length,
  shadowing: shadowing.length,
  grammarLessons: grammarLessons.length,
  grammarTopics: grammarTopics.length,
  rehearsals: rehearsals.length,
});
