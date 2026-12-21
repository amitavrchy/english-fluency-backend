import { Injectable, NotFoundException } from '@nestjs/common';
import { ERROR_CODES } from '../../common/constants/error-codes.js';
import { skipTake, toPaginated } from '../../common/dto/pagination.dto.js';
import { assertUnlocked, gateItems, gateSummary } from '../../common/utils/content-gating.js';
import { orderedIndex } from '../../common/utils/ordered-index.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { isCorrectAnswer } from './answer-checker.js';
import type { ListTopicsQueryDto } from './grammar.dto.js';

const TOPIC_ORDER = [{ level: 'asc' as const }, { position: 'asc' as const }, { slug: 'asc' as const }];
const PUBLISHED = { status: 'PUBLISHED' as const };

@Injectable()
export class GrammarService {
  constructor(private readonly prisma: PrismaService) {}

  /** Position of every published topic; the first 30% (by level, then position) are free. */
  private async topicIndex() {
    return orderedIndex(
      await this.prisma.grammarTopic.findMany({ where: PUBLISHED, orderBy: TOPIC_ORDER, select: { id: true } }),
    );
  }

  async listTopics(query: ListTopicsQueryDto, isPro: boolean) {
    const where = {
      ...PUBLISHED,
      ...(query.level ? { level: query.level } : {}),
    };
    const [items, total, index] = await Promise.all([
      this.prisma.grammarTopic.findMany({
        where,
        orderBy: TOPIC_ORDER,
        select: { id: true, slug: true, title: true, bnTitle: true, level: true, position: true },
        ...skipTake(query.page, query.pageSize),
      }),
      this.prisma.grammarTopic.count({ where }),
      this.topicIndex(),
    ]);
    const gate = gateSummary(isPro, index.total);
    // The list never includes explanations, so a lock card is the same row with `locked: true`.
    const gated = gateItems(items, { isPro, total: index.total, indexOf: (topic) => index.indexOf(topic.id), toLockCard: (topic) => topic });
    const page = toPaginated(gated, total, query.page, query.pageSize);
    return {
      data: { items: page.items, meta: { ...page.meta, freeLimit: gate.freeLimit, requiresUpgrade: gate.requiresUpgrade } },
      gate,
    };
  }

  async getTopic(slug: string, isPro: boolean) {
    const topic = await this.prisma.grammarTopic.findFirst({
      where: { slug, ...PUBLISHED },
      include: {
        // Accepted answers are never sent to the client; use the check endpoint.
        exercises: {
          orderBy: { position: 'asc' },
          select: { id: true, type: true, prompt: true, options: true, position: true },
        },
      },
    });
    if (!topic) {
      throw new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message: 'Topic not found' });
    }
    if (!isPro) {
      const index = await this.topicIndex();
      assertUnlocked(false, index.indexOf(topic.id), index.total);
    }
    return topic;
  }

  async checkAnswer(exerciseId: string, answer: string) {
    const exercise = await this.prisma.grammarExercise.findUnique({ where: { id: exerciseId } });
    if (!exercise) {
      throw new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message: 'Exercise not found' });
    }
    const accepted = Array.isArray(exercise.answers) ? exercise.answers.map(String) : [];
    const isCorrect = isCorrectAnswer(answer, accepted);
    return {
      isCorrect,
      correctAnswer: isCorrect ? undefined : accepted[0],
      explanation: exercise.explanation,
      bnExplanation: exercise.bnExplanation,
    };
  }
}
