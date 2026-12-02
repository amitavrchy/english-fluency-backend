import { Injectable, NotFoundException } from '@nestjs/common';
import { ERROR_CODES } from '../../common/constants/error-codes.js';
import { skipTake, toPaginated } from '../../common/dto/pagination.dto.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import { isCorrectAnswer } from './answer-checker.js';
import type { ListTopicsQueryDto } from './grammar.dto.js';

@Injectable()
export class GrammarService {
  constructor(private readonly prisma: PrismaService) {}

  async listTopics(query: ListTopicsQueryDto) {
    const where = {
      status: 'PUBLISHED' as const,
      ...(query.level ? { level: query.level } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.grammarTopic.findMany({
        where,
        orderBy: [{ level: 'asc' }, { position: 'asc' }],
        select: { id: true, slug: true, title: true, bnTitle: true, level: true, position: true },
        ...skipTake(query.page, query.pageSize),
      }),
      this.prisma.grammarTopic.count({ where }),
    ]);
    return toPaginated(items, total, query.page, query.pageSize);
  }

  async getTopic(slug: string) {
    const topic = await this.prisma.grammarTopic.findFirst({
      where: { slug, status: 'PUBLISHED' },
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
