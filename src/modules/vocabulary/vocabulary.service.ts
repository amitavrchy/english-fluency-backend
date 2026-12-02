import { Injectable, NotFoundException } from '@nestjs/common';
import { skipTake, toPaginated } from '../../common/dto/pagination.dto.js';
import { ERROR_CODES } from '../../common/constants/error-codes.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { ListWordsQueryDto } from './vocabulary.dto.js';

@Injectable()
export class VocabularyService {
  constructor(private readonly prisma: PrismaService) {}

  async listWords(query: ListWordsQueryDto) {
    const where: Prisma.WordWhereInput = {
      status: 'PUBLISHED',
      ...(query.level ? { level: query.level } : {}),
      ...(query.q ? { lemma: { startsWith: query.q.toLowerCase(), mode: 'insensitive' } } : {}),
      ...(query.list ? { listItems: { some: { list: { slug: query.list } } } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.word.findMany({
        where,
        orderBy: [{ frequencyRank: 'asc' }, { lemma: 'asc' }],
        include: { meanings: { orderBy: { position: 'asc' }, take: 1 } },
        ...skipTake(query.page, query.pageSize),
      }),
      this.prisma.word.count({ where }),
    ]);
    return toPaginated(items, total, query.page, query.pageSize);
  }

  async getWord(id: string) {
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
    return word;
  }

  listWordLists() {
    return this.prisma.wordList.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: { title: 'asc' },
      include: { _count: { select: { items: true } } },
    });
  }
}
