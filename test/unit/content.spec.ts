import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { ContentType } from '../../src/generated/prisma/enums.js';
import { contentSchemas, levelOf, slugOf, titleOf } from '../../src/modules/content/content.schemas.js';
import { appWordSchema, appWordToDb, dbWordToApp } from '../../src/modules/content/word.mapping.js';

const dir = new URL('../../prisma/seed-data/content/', import.meta.url);
const read = (name: string) => JSON.parse(readFileSync(new URL(name, dir), 'utf8')) as Record<string, unknown>[];

const files: [ContentType, string][] = [
  ['MISSION', 'missions.json'],
  ['PHRASE', 'phrases.json'],
  ['REHEARSAL', 'rehearsals.json'],
  ['FIX', 'fixes.json'],
  ['STORY', 'stories.json'],
  ['STORY_SERIES', 'story-series.json'],
  ['SOUND_PAIR', 'sound-pairs.json'],
  ['GRAMMAR_LESSON', 'grammar-lessons.json'],
];

describe('content export', () => {
  it.each(files)('every %s document is valid and has a unique id', (type, file) => {
    const docs = read(file);
    expect(docs.length).toBeGreaterThan(0);
    const slugs = docs.map((doc) => {
      const parsed = contentSchemas[type].parse(doc) as Record<string, unknown>;
      expect(titleOf(type, parsed).length).toBeGreaterThan(0);
      return slugOf(type, parsed);
    });
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it('every word is valid and survives a database round trip', () => {
    const words = read('words.json').map((raw) => appWordSchema.parse(raw));
    expect(words.length).toBeGreaterThanOrEqual(4000);
    for (const word of words.slice(0, 400)) {
      const db = appWordToDb(word);
      const back = dbWordToApp({
        ...db.word,
        meanings: db.meanings.map((m, i) => ({ ...m, id: `m${i}` })),
        examples: db.examples,
      });
      expect(back.lemma).toBe(word.lemma);
      expect(back.meanings[0].bnMeaning).toBe(word.meanings[0].bnMeaning);
      expect(back.examples?.[0]?.answer).toBe(word.examples?.[0]?.answer);
      expect((back as Record<string, unknown>).context).toEqual(word.context);
    }
  });
});

describe('content schemas', () => {
  it('rejects a grammar quiz whose answer is not an option', () => {
    const result = contentSchemas.GRAMMAR_LESSON.safeParse({
      slug: 'x',
      title: 'X',
      bnTitle: 'এক্স',
      level: 'B1',
      intro: 'i',
      rules: [{ en: 'r', bn: 'র' }],
      examples: [{ en: 'e', bn: 'এ' }],
      quiz: [{ prompt: 'p', options: ['a', 'b'], answer: 'c' }],
    });
    expect(result.success).toBe(false);
  });

  it('reads level only when it is a CEFR level', () => {
    expect(levelOf({ level: 'C1' })).toBe('C1');
    expect(levelOf({ level: 'expert' })).toBeNull();
  });
});
