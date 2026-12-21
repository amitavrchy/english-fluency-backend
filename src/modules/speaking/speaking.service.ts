import { Injectable } from '@nestjs/common';
import { skipTake, toPaginated } from '../../common/dto/pagination.dto.js';
import { gateItems, gateSummary, preview, type GateSummary } from '../../common/utils/content-gating.js';
import { orderedIndex } from '../../common/utils/ordered-index.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import type { ListDrillsQueryDto, SpeakingContentQueryDto } from './speaking.dto.js';

const PUBLISHED = { status: 'PUBLISHED' as const };
const SHADOWING_ORDER = [{ level: 'asc' as const }, { createdAt: 'asc' as const }, { id: 'asc' as const }];
const DRILL_ORDER = [{ level: 'asc' as const }, { title: 'asc' as const }, { id: 'asc' as const }];
const PROMPT_ORDER = SHADOWING_ORDER;

/** Short teaser for locked shadowing sentences / prompts (the full text is the content). */
const TEASER_CHARS = 40;

/**
 * Speaking content. Each list is gated by the item's position in the whole published collection
 * (same order as the list), so level/topic/type filters cannot unlock more than the free 30%.
 */
@Injectable()
export class SpeakingService {
  constructor(private readonly prisma: PrismaService) {}

  private paginated<T extends object>(
    items: T[],
    total: number,
    query: SpeakingContentQueryDto,
    gate: GateSummary,
  ) {
    const page = toPaginated(items, total, query.page, query.pageSize);
    return {
      data: { items: page.items, meta: { ...page.meta, freeLimit: gate.freeLimit, requiresUpgrade: gate.requiresUpgrade } },
      gate,
    };
  }

  async listShadowingSentences(query: SpeakingContentQueryDto, isPro: boolean) {
    const where = {
      ...PUBLISHED,
      ...(query.level ? { level: query.level } : {}),
      ...(query.topic ? { topic: query.topic } : {}),
    };
    const [items, total, order] = await Promise.all([
      this.prisma.shadowingSentence.findMany({ where, orderBy: SHADOWING_ORDER, ...skipTake(query.page, query.pageSize) }),
      this.prisma.shadowingSentence.count({ where }),
      this.prisma.shadowingSentence.findMany({ where: PUBLISHED, orderBy: SHADOWING_ORDER, select: { id: true } }),
    ]);
    const index = orderedIndex(order);
    const gated = gateItems(items, {
      isPro,
      total: index.total,
      indexOf: (item) => index.indexOf(item.id),
      toLockCard: ({ id, level, topic, durationMs, referenceWpm, text }) => ({
        id,
        level,
        topic,
        durationMs,
        referenceWpm,
        preview: preview(text, TEASER_CHARS),
      }),
    });
    return this.paginated(gated, total, query, gateSummary(isPro, index.total));
  }

  async listDrills(query: ListDrillsQueryDto, isPro: boolean) {
    const where = {
      ...PUBLISHED,
      ...(query.level ? { level: query.level } : {}),
      ...(query.type ? { type: query.type } : {}),
    };
    const [items, total, order] = await Promise.all([
      this.prisma.speakingDrill.findMany({ where, orderBy: DRILL_ORDER, ...skipTake(query.page, query.pageSize) }),
      this.prisma.speakingDrill.count({ where }),
      this.prisma.speakingDrill.findMany({ where: PUBLISHED, orderBy: DRILL_ORDER, select: { id: true } }),
    ]);
    const index = orderedIndex(order);
    const gated = gateItems(items, {
      isPro,
      total: index.total,
      indexOf: (item) => index.indexOf(item.id),
      // Drill items (text, audio, IPA) and instructions are the content.
      toLockCard: ({ id, slug, type, title, bnTitle, level }) => ({ id, slug, type, title, bnTitle, level }),
    });
    return this.paginated(gated, total, query, gateSummary(isPro, index.total));
  }

  async listPrompts(query: SpeakingContentQueryDto, isPro: boolean) {
    const where = {
      ...PUBLISHED,
      ...(query.level ? { level: query.level } : {}),
      ...(query.topic ? { topic: query.topic } : {}),
    };
    const [items, total, order] = await Promise.all([
      this.prisma.speakingPrompt.findMany({ where, orderBy: PROMPT_ORDER, ...skipTake(query.page, query.pageSize) }),
      this.prisma.speakingPrompt.count({ where }),
      this.prisma.speakingPrompt.findMany({ where: PUBLISHED, orderBy: PROMPT_ORDER, select: { id: true } }),
    ]);
    const index = orderedIndex(order);
    const gated = gateItems(items, {
      isPro,
      total: index.total,
      indexOf: (item) => index.indexOf(item.id),
      toLockCard: ({ id, level, topic, prepSeconds, speakSeconds, prompt }) => ({
        id,
        level,
        topic,
        prepSeconds,
        speakSeconds,
        preview: preview(prompt, TEASER_CHARS),
      }),
    });
    return this.paginated(gated, total, query, gateSummary(isPro, index.total));
  }
}
