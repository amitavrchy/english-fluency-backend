import { Injectable } from '@nestjs/common';
import { skipTake, toPaginated } from '../../common/dto/pagination.dto.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import type { ListDrillsQueryDto, SpeakingContentQueryDto } from './speaking.dto.js';

@Injectable()
export class SpeakingService {
  constructor(private readonly prisma: PrismaService) {}

  async listShadowingSentences(query: SpeakingContentQueryDto) {
    const where = {
      status: 'PUBLISHED' as const,
      ...(query.level ? { level: query.level } : {}),
      ...(query.topic ? { topic: query.topic } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.shadowingSentence.findMany({
        where,
        orderBy: [{ level: 'asc' }, { createdAt: 'asc' }],
        ...skipTake(query.page, query.pageSize),
      }),
      this.prisma.shadowingSentence.count({ where }),
    ]);
    return toPaginated(items, total, query.page, query.pageSize);
  }

  async listDrills(query: ListDrillsQueryDto) {
    const where = {
      status: 'PUBLISHED' as const,
      ...(query.level ? { level: query.level } : {}),
      ...(query.type ? { type: query.type } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.speakingDrill.findMany({
        where,
        orderBy: [{ level: 'asc' }, { title: 'asc' }],
        ...skipTake(query.page, query.pageSize),
      }),
      this.prisma.speakingDrill.count({ where }),
    ]);
    return toPaginated(items, total, query.page, query.pageSize);
  }

  async listPrompts(query: SpeakingContentQueryDto) {
    const where = {
      status: 'PUBLISHED' as const,
      ...(query.level ? { level: query.level } : {}),
      ...(query.topic ? { topic: query.topic } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.speakingPrompt.findMany({
        where,
        orderBy: [{ level: 'asc' }, { createdAt: 'asc' }],
        ...skipTake(query.page, query.pageSize),
      }),
      this.prisma.speakingPrompt.count({ where }),
    ]);
    return toPaginated(items, total, query.page, query.pageSize);
  }
}
