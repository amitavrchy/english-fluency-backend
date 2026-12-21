/* eslint-disable @typescript-eslint/require-await */
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../../src/database/prisma/prisma.service.js';
import { ContentService } from '../../src/modules/content/content.service.js';
import { GrammarService } from '../../src/modules/grammar/grammar.service.js';
import { VocabularyService } from '../../src/modules/vocabulary/vocabulary.service.js';

/** 10 published stories, s0..s9; levels alternate A1/B1. */
const stories = Array.from({ length: 10 }, (_, i) => ({
  slug: `s${i}`,
  level: i % 2 === 0 ? 'A1' : 'B1',
  data: { id: `s${i}`, title: `Story ${i}`, level: i % 2 === 0 ? 'A1' : 'B1', blurb: 'b', paragraphs: [`text ${i}`] },
}));

function contentPrisma() {
  return {
    contentItem: {
      findMany: vi.fn(async ({ select }: { select: Record<string, boolean> }) =>
        select.data ? stories : stories.map(({ slug }) => ({ slug })),
      ),
      findFirst: vi.fn(async ({ where }: { where: { slug: string } }) => {
        const item = stories.find((story) => story.slug === where.slug);
        return item ? { data: item.data } : null;
      }),
    },
  } as unknown as PrismaService;
}

describe('ContentService gating (/life)', () => {
  it('returns every item, locking and stripping everything past the first 30% for guests', async () => {
    const { data, gate } = await new ContentService(contentPrisma()).listGated('STORY', false);
    expect(data).toHaveLength(10);
    expect(gate).toEqual({ total: 10, freeLimit: 3, requiresUpgrade: true });
    expect(data.slice(0, 3).every((item) => item.locked === false && Array.isArray(item.paragraphs))).toBe(true);
    expect(data.slice(3).every((item) => item.locked === true && !('paragraphs' in item))).toBe(true);
    expect(data[5]).toMatchObject({ id: 's5', title: 'Story 5', level: 'B1', locked: true });
  });

  it('unlocks everything for Pro readers', async () => {
    const { data, gate } = await new ContentService(contentPrisma()).listGated('STORY', true);
    expect(data.every((item) => item.locked === false && 'paragraphs' in item)).toBe(true);
    expect(gate.requiresUpgrade).toBe(false);
  });

  it('a level filter cannot unlock more than the global first 30%', async () => {
    const { data } = await new ContentService(contentPrisma()).listGated('STORY', false, (_doc, level) => level === 'B1');
    // B1 stories are s1, s3, s5, s7, s9: only s1 is inside the global free part (s0..s2).
    expect(data.map((item) => [item.id, item.locked])).toEqual([
      ['s1', false],
      ['s3', true],
      ['s5', true],
      ['s7', true],
      ['s9', true],
    ]);
  });

  it('single item: free part is open, the rest throws 403 PRO_REQUIRED unless Pro', async () => {
    const service = new ContentService(contentPrisma());
    await expect(service.getGated('STORY', 's2', false)).resolves.toMatchObject({ id: 's2' });
    const error = await service.getGated('STORY', 's3', false).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ForbiddenException);
    expect((error as ForbiddenException).getResponse()).toMatchObject({ code: 'PRO_REQUIRED' });
    await expect(service.getGated('STORY', 's9', true)).resolves.toMatchObject({ id: 's9', paragraphs: ['text 9'] });
    await expect(service.getGated('STORY', 'nope', false)).rejects.toBeInstanceOf(NotFoundException);
  });

  it('phrase search does not match English variants of locked phrases for guests', async () => {
    const phrases = Array.from({ length: 10 }, (_, i) => ({
      slug: `p${i}`,
      level: 'A1',
      data: { id: `p${i}`, bn: `বাংলা ${i}`, situation: 'office', variants: [{ en: `secret english ${i}` }] },
    }));
    const prisma = { contentItem: { findMany: vi.fn(async () => phrases) } } as unknown as PrismaService;
    const service = new ContentService(prisma);
    expect((await service.searchPhrases('secret english 9', undefined, undefined, false)).data).toEqual([]);
    expect((await service.searchPhrases('secret english 1', undefined, undefined, false)).data).toHaveLength(1);
    const pro = await service.searchPhrases('secret english 9', undefined, undefined, true);
    expect(pro.data).toMatchObject([{ id: 'p9', locked: false }]);
  });
});

/** 10 published words; free = first 3 by frequency order: w0, w1, w2. */
const wordIds = Array.from({ length: 10 }, (_, i) => `w${i}`);
function wordPrisma() {
  const word = (id: string) => ({
    id,
    lemma: id,
    partOfSpeech: 'NOUN',
    level: 'A1',
    frequencyRank: Number(id.slice(1)),
    meanings: [{ bnMeaning: 'অর্থ' }],
    examples: [],
    relations: [],
  });
  return {
    word: {
      count: vi.fn(async () => wordIds.length),
      findMany: vi.fn(async (args: { take?: number; select?: unknown; skip?: number }) => {
        if (args.select) return wordIds.slice(0, args.take).map((id) => ({ id }));
        return wordIds.slice(args.skip ?? 0, (args.skip ?? 0) + (args.take ?? 10)).map(word);
      }),
      findFirst: vi.fn(async ({ where }: { where: { id: string } }) => (wordIds.includes(where.id) ? word(where.id) : null)),
    },
  } as unknown as PrismaService;
}

describe('VocabularyService gating', () => {
  it('marks words past the first 30% as locked, strips meanings, and reports freeLimit in meta', async () => {
    const prisma = wordPrisma();
    const service = new VocabularyService(prisma, new ContentService(prisma));
    const { data, gate } = await service.listWords({ page: 1, pageSize: 10 }, false);
    expect(data.meta).toMatchObject({ total: 10, freeLimit: 3, requiresUpgrade: true });
    expect(gate.requiresUpgrade).toBe(true);
    expect(data.items.map((w) => w.locked)).toEqual([false, false, false, true, true, true, true, true, true, true]);
    expect(data.items[0]).toHaveProperty('meanings');
    expect(data.items[5]).not.toHaveProperty('meanings');
  });

  it('page 2 uses the global index, not the page index', async () => {
    const prisma = wordPrisma();
    const service = new VocabularyService(prisma, new ContentService(prisma));
    const { data } = await service.listWords({ page: 2, pageSize: 2 }, false);
    // Page 2 = w2 (free), w3 (locked).
    expect(data.items.map((w) => [w.id, w.locked])).toEqual([
      ['w2', false],
      ['w3', true],
    ]);
  });

  it('opening a locked word throws PRO_REQUIRED for non-Pro, works for Pro', async () => {
    const prisma = wordPrisma();
    const service = new VocabularyService(prisma, new ContentService(prisma));
    await expect(service.getWord('w1', false)).resolves.toMatchObject({ id: 'w1' });
    await expect(service.getWord('w7', false)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.getWord('w7', true)).resolves.toMatchObject({ id: 'w7' });
    await expect(service.getWord('missing', false)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('GrammarService gating', () => {
  const topics = Array.from({ length: 4 }, (_, i) => ({ id: `t${i}`, slug: `topic-${i}` }));
  const prisma = {
    grammarTopic: {
      findMany: vi.fn(async () => topics),
      count: vi.fn(async () => topics.length),
      findFirst: vi.fn(async ({ where }: { where: { slug: string } }) => {
        const topic = topics.find((t) => t.slug === where.slug);
        return topic ? { ...topic, explanation: 'full', exercises: [] } : null;
      }),
    },
  } as unknown as PrismaService;

  it('free topics open for guests; the rest need Pro', async () => {
    const service = new GrammarService(prisma);
    // 4 topics → 2 free.
    await expect(service.getTopic('topic-1', false)).resolves.toMatchObject({ slug: 'topic-1' });
    await expect(service.getTopic('topic-2', false)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.getTopic('topic-3', true)).resolves.toMatchObject({ slug: 'topic-3' });
    const { data } = await service.listTopics({ page: 1, pageSize: 20 }, false);
    expect(data.items.map((t) => t.locked)).toEqual([false, false, true, true]);
    expect(data.meta).toMatchObject({ freeLimit: 2, requiresUpgrade: true });
  });
});
