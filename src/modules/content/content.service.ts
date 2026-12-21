import { Injectable, NotFoundException } from '@nestjs/common';
import { ERROR_CODES } from '../../common/constants/error-codes.js';
import {
  assertUnlocked,
  computeFreeLimit,
  gateItems,
  gateSummary,
  proRequired,
} from '../../common/utils/content-gating.js';
import type { GatedResult } from '../../common/utils/gated-response.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { CefrLevel, ContentType } from '../../generated/prisma/enums.js';
import { lockCard, lockedWord } from './content.lock.js';
import { dbWordToApp } from './word.mapping.js';

const WORD_INCLUDE = {
  meanings: { orderBy: { position: 'asc' as const } },
  examples: { orderBy: { createdAt: 'asc' as const } },
};

/**
 * The canonical order of the word collection for the free 30%: most frequent first, then
 * alphabetical. Shared with /vocabulary/words so "first 30%" means the same words everywhere.
 */
export const WORD_ACCESS_ORDER: Prisma.WordOrderByWithRelationInput[] = [
  { frequencyRank: { sort: 'asc', nulls: 'last' } },
  { lemma: 'asc' },
  { id: 'asc' },
];

const CONTENT_ORDER: Prisma.ContentItemOrderByWithRelationInput[] = [
  { position: 'asc' },
  { createdAt: 'asc' },
  { slug: 'asc' },
];

/** All published words change rarely; cache the full list briefly to keep /life/words/all cheap. */
const ALL_WORDS_TTL_MS = 60_000;

export type Gated<T> = GatedResult<T>;

export interface WordAccess {
  freeIds: Set<string>;
  total: number;
  freeLimit: number;
}

type Doc = Record<string, unknown>;

const STORY_WORD_MARK = /\[\[([^|\]]+)\|([^\]]+)\]\]/g;

function extractStoryWordIds(doc: Doc): string[] {
  const paragraphs = Array.isArray(doc.paragraphs) ? doc.paragraphs : [];
  const ids: string[] = [];
  for (const p of paragraphs) {
    if (typeof p !== 'string') continue;
    for (const match of p.matchAll(STORY_WORD_MARK)) {
      const id = match[2]?.trim();
      if (id && !ids.includes(id)) ids.push(id);
    }
  }
  return ids;
}


/** Read side of the life content (missions, phrases, stories…) in the shape the web app renders. */
@Injectable()
export class ContentService {
  private allWords: { at: number; data: Doc[] } | null = null;
  private wordAccessCache: { at: number; value: WordAccess } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  /** Every published item of a type, in display order (the order the free 30% is taken from). */
  private async ordered(type: ContentType) {
    return this.prisma.contentItem.findMany({
      where: { type, status: 'PUBLISHED' },
      orderBy: CONTENT_ORDER,
      select: { slug: true, level: true, data: true },
    });
  }

  /**
   * A list with every item marked `locked`. Lock state comes from the item's position in the whole
   * collection, so filtering (level, search) can never unlock more than the free 30%.
   */
  async listGated(type: ContentType, isPro: boolean, filter: (doc: Doc, level: CefrLevel | null) => boolean = () => true) {
    const all = await this.ordered(type);
    const indexed = all.map((item, index) => ({ doc: item.data as Doc, level: item.level, index }));
    const visible = indexed.filter((item) => filter(item.doc, item.level));
    const data = gateItems(visible, {
      isPro,
      total: all.length,
      indexOf: (item) => item.index,
      toLockCard: (item) => lockCard(type, item.doc),
    }).map((row) => (row.locked ? row : { ...(row.doc as Doc), locked: false }));
    return { data, gate: gateSummary(isPro, all.length) };
  }

  async get(type: ContentType, slug: string) {
    const item = await this.prisma.contentItem.findFirst({
      where: { type, slug, status: 'PUBLISHED' },
      select: { data: true },
    });
    if (!item) throw new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message: 'Not found' });
    return item.data as Doc;
  }

  /** A single item; outside the free 30% it needs Pro (403 PRO_REQUIRED). */
  async getGated(type: ContentType, slug: string, isPro: boolean) {
    const doc = await this.get(type, slug);
    if (!isPro) {
      const slugs = await this.prisma.contentItem.findMany({
        where: { type, status: 'PUBLISHED' },
        orderBy: CONTENT_ORDER,
        select: { slug: true },
      });
      assertUnlocked(false, slugs.findIndex((item) => item.slug === slug), slugs.length);
    }
    if (type === 'STORY') {
      const wordIds = extractStoryWordIds(doc);
      if (wordIds.length > 0) {
        const words = await this.prisma.word.findMany({
          where: { id: { in: wordIds }, status: 'PUBLISHED' },
          include: WORD_INCLUDE,
        });
        const byId = new Map(words.map((w) => [w.id, { ...dbWordToApp(w), locked: false }]));
        const storyWords = wordIds.map((id) => byId.get(id)).filter((w) => w !== undefined);
        return { ...doc, storyWords };
      }
    }
    return doc;
  }

  /**
   * Phrase search over Bangla, romanised keywords, situation and English variants. For non-Pro
   * readers the English variants of locked phrases are not searched, so search cannot reveal them.
   */
  async searchPhrases(q: string | undefined, mission: string | undefined, level: CefrLevel | undefined, isPro: boolean) {
    const all = await this.ordered('PHRASE');
    const freeLimit = computeFreeLimit(all.length);
    const searchable = new Set(all.filter((_item, i) => isPro || i < freeLimit).map((item) => item.slug));
    const needle = q?.trim().toLowerCase();
    return this.listGated('PHRASE', isPro, (phrase, phraseLevel) => {
      if (level && phraseLevel !== level) return false;
      if (mission && !(phrase.missionIds as string[] | undefined)?.includes(mission)) return false;
      if (!needle) return true;
      const variants = searchable.has(String(phrase.id))
        ? ((phrase.variants as { en: string }[] | undefined) ?? []).map((variant) => variant.en)
        : [];
      const haystack = [phrase.bn, phrase.situation, ...((phrase.roman as string[] | undefined) ?? []), ...variants]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }

  /** Which words are in the free 30% (by WORD_ACCESS_ORDER). Cached like the full word list. */
  async wordAccess(): Promise<WordAccess> {
    if (this.wordAccessCache && Date.now() - this.wordAccessCache.at < ALL_WORDS_TTL_MS) {
      return this.wordAccessCache.value;
    }
    const where = { status: 'PUBLISHED' as const };
    const total = await this.prisma.word.count({ where });
    const freeLimit = computeFreeLimit(total);
    const free = await this.prisma.word.findMany({ where, orderBy: WORD_ACCESS_ORDER, select: { id: true }, take: freeLimit });
    const value = { freeIds: new Set(free.map((word) => word.id)), total, freeLimit };
    this.wordAccessCache = { at: Date.now(), value };
    return value;
  }

  /** Marks words locked/unlocked; locked words lose meanings, examples and hooks. */
  async gateWords<T extends { id: string }>(words: T[], isPro: boolean): Promise<Gated<Doc[]>> {
    const access = await this.wordAccess();
    const data = words.map((word) =>
      isPro || access.freeIds.has(word.id)
        ? { ...word, locked: false }
        : { ...lockedWord(word as unknown as Doc), locked: true },
    );
    return { data, gate: gateSummary(isPro, access.total) };
  }

  /** Throws PRO_REQUIRED when a non-Pro reader opens a word outside the free 30%. */
  async assertWordUnlocked(id: string, isPro: boolean): Promise<void> {
    if (isPro) return;
    if (!(await this.wordAccess()).freeIds.has(id)) throw proRequired();
  }

  async wordsByIds(ids: string[], isPro: boolean) {
    const unique = [...new Set(ids)].slice(0, 500);
    const words = await this.prisma.word.findMany({
      where: { id: { in: unique }, status: 'PUBLISHED' },
      include: WORD_INCLUDE,
    });
    const byId = new Map(words.map((word) => [word.id, dbWordToApp(word)]));
    const found = unique.map((id) => byId.get(id)).filter((word) => word !== undefined);
    return this.gateWords(found, isPro);
  }

  async allWordsList(isPro: boolean) {
    if (!this.allWords || Date.now() - this.allWords.at >= ALL_WORDS_TTL_MS) {
      const words = await this.prisma.word.findMany({
        where: { status: 'PUBLISHED' },
        include: WORD_INCLUDE,
        orderBy: [{ level: 'desc' }, { lemma: 'asc' }],
      });
      this.allWords = { at: Date.now(), data: words.map(dbWordToApp) };
    }
    return this.gateWords(this.allWords.data as (Doc & { id: string })[], isPro);
  }

  /** Called after admin edits so readers see changes immediately. */
  invalidateWords() {
    this.allWords = null;
    this.wordAccessCache = null;
  }
}
