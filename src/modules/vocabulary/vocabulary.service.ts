import { Injectable, NotFoundException } from '@nestjs/common';
import { skipTake, toPaginated } from '../../common/dto/pagination.dto.js';
import { ERROR_CODES } from '../../common/constants/error-codes.js';
import { gateItems, gateSummary } from '../../common/utils/content-gating.js';
import type { GatedResult } from '../../common/utils/gated-response.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { ContentService, WORD_ACCESS_ORDER } from '../content/content.service.js';
import type { ListWordsQueryDto } from './vocabulary.dto.js';

@Injectable()
export class VocabularyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly content: ContentService,
  ) {}

  /**
   * Paginated words, most frequent first. Each word is `locked` unless it is in the first 30% of
   * the whole published collection (same order), so filters cannot unlock extra words.
   */
  async listWords(query: ListWordsQueryDto, isPro: boolean) {
    const where: Prisma.WordWhereInput = {
      status: 'PUBLISHED',
      ...(query.level ? { level: query.level } : {}),
      ...(query.q ? { lemma: { startsWith: query.q.toLowerCase(), mode: 'insensitive' } } : {}),
      ...(query.list ? { listItems: { some: { list: { slug: query.list } } } } : {}),
    };
    const [items, total, access] = await Promise.all([
      this.prisma.word.findMany({
        where,
        orderBy: WORD_ACCESS_ORDER,
        include: { meanings: { orderBy: { position: 'asc' }, take: 1 } },
        ...skipTake(query.page, query.pageSize),
      }),
      this.prisma.word.count({ where }),
      this.content.wordAccess(),
    ]);
    const gated = items.map((word) =>
      isPro || access.freeIds.has(word.id)
        ? { ...word, locked: false }
        : {
            id: word.id,
            lemma: word.lemma,
            partOfSpeech: word.partOfSpeech,
            level: word.level,
            frequencyRank: word.frequencyRank,
            locked: true,
          },
    );
    const gate = gateSummary(isPro, access.total);
    const page = toPaginated(gated, total, query.page, query.pageSize);
    return {
      data: { items: page.items, meta: { ...page.meta, freeLimit: gate.freeLimit, requiresUpgrade: gate.requiresUpgrade } },
      gate,
    };
  }

  async getWord(id: string, isPro: boolean) {
    const word = await this.prisma.word.findFirst({
      where: { id, status: 'PUBLISHED' },
      include: {
        meanings: { orderBy: { position: 'asc' } },
        examples: true,
        relations: { include: { to: { select: { id: true, lemma: true } } } },
      },
    });
    if (!word) {
      throw new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message: 'Word not found' });
    }
    await this.content.assertWordUnlocked(word.id, isPro);
    return word;
  }

  async listWordLists(isPro: boolean): Promise<GatedResult<Record<string, unknown>[]>> {
    const lists = await this.prisma.wordList.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: [{ title: 'asc' }, { id: 'asc' }],
      include: { _count: { select: { items: true } } },
    });
    const data = gateItems(lists, {
      isPro,
      total: lists.length,
      toLockCard: ({ id, slug, title, bnTitle, level, _count }) => ({ id, slug, title, bnTitle, level, _count }),
    });
    return { data, gate: gateSummary(isPro, lists.length) };
  }
}
