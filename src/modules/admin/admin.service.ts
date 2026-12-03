import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { z } from 'zod';
import { ERROR_CODES } from '../../common/constants/error-codes.js';
import { skipTake, toPaginated } from '../../common/dto/pagination.dto.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { CefrLevel, ContentStatus, ContentType } from '../../generated/prisma/enums.js';
import { CONTENT_TYPE_PATHS, contentSchemas, levelOf, slugOf, titleOf } from '../content/content.schemas.js';
import { ContentService } from '../content/content.service.js';
import { appWordSchema, appWordToDb, dbWordToApp } from '../content/word.mapping.js';

const status = z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).default('PUBLISHED');
const level = z.enum(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);

const contentBody = z.object({ data: z.record(z.string(), z.unknown()), status });
const wordBody = z.object({ word: appWordSchema, status });
const shadowingBody = z.object({
  id: z.string().trim().min(1).max(60).optional(),
  text: z.string().trim().min(1).max(500),
  bnTranslation: z.string().trim().min(1).max(500),
  level,
  topic: z.string().trim().max(80).nullable().default(null),
  audioUrl: z.string().max(500).default(''),
  durationMs: z.number().int().positive().max(60_000).optional(),
  status,
});
const promptBody = z.object({
  id: z.string().trim().min(1).max(60).optional(),
  prompt: z.string().trim().min(1).max(500),
  bnPrompt: z.string().trim().max(500).nullable().default(null),
  topic: z.string().trim().max(80).nullable().default(null),
  level,
  prepSeconds: z.number().int().min(0).max(300).default(15),
  speakSeconds: z.number().int().min(10).max(600).default(60),
  usefulPhrases: z.array(z.object({ en: z.string().min(1), bn: z.string().optional() })).default([]),
  status,
});

export interface ListQuery {
  q?: string;
  level?: CefrLevel;
  status?: ContentStatus;
  page: number;
  pageSize: number;
}

/** Turns a Zod failure into the standard 400 envelope with field paths. */
function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (result.success) return result.data;
  const errors: Record<string, string[]> = {};
  for (const issue of result.error.issues) {
    const path = issue.path.join('.') || '(root)';
    (errors[path] ??= []).push(issue.message);
  }
  throw new BadRequestException({ code: ERROR_CODES.VALIDATION, message: 'Validation failed', errors });
}

const notFound = () => new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message: 'Not found' });

/** Create, read, update and delete for every kind of learning content. */
@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly content: ContentService,
  ) {}

  contentType(path: string): ContentType {
    const type = CONTENT_TYPE_PATHS[path];
    if (!type) throw notFound();
    return type;
  }

  async summary() {
    const [byType, words, shadowing, prompts] = await Promise.all([
      this.prisma.contentItem.groupBy({ by: ['type'], _count: { _all: true } }),
      this.prisma.word.count(),
      this.prisma.shadowingSentence.count(),
      this.prisma.speakingPrompt.count(),
    ]);
    const counts: Record<string, number> = { words, shadowing, prompts };
    for (const [path, type] of Object.entries(CONTENT_TYPE_PATHS)) {
      counts[path] = byType.find((row) => row.type === type)?._count._all ?? 0;
    }
    return counts;
  }

  // ── Content items ─────────────────────────────────────────────────────────────────────────────

  async listContent(type: ContentType, query: ListQuery) {
    const where: Prisma.ContentItemWhereInput = {
      type,
      ...(query.level ? { level: query.level } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: query.q, mode: 'insensitive' } },
              { slug: { contains: query.q, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.contentItem.findMany({
        where,
        orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
        select: { id: true, slug: true, title: true, level: true, status: true, position: true, updatedAt: true },
        ...skipTake(query.page, query.pageSize),
      }),
      this.prisma.contentItem.count({ where }),
    ]);
    return toPaginated(items, total, query.page, query.pageSize);
  }

  async getContent(type: ContentType, slug: string) {
    const item = await this.prisma.contentItem.findUnique({ where: { type_slug: { type, slug } } });
    if (!item) throw notFound();
    return item;
  }

  async createContent(type: ContentType, body: unknown) {
    const input = parse(contentBody, body);
    const data = parse(contentSchemas[type] as z.ZodType<Record<string, unknown>>, input.data);
    const slug = slugOf(type, data);
    const exists = await this.prisma.contentItem.findUnique({ where: { type_slug: { type, slug } } });
    if (exists) throw new ConflictException({ code: ERROR_CODES.CONFLICT, message: `"${slug}" already exists` });
    const last = await this.prisma.contentItem.aggregate({ where: { type }, _max: { position: true } });
    return this.prisma.contentItem.create({
      data: {
        type,
        slug,
        title: titleOf(type, data).slice(0, 300),
        level: levelOf(data),
        position: (last._max.position ?? -1) + 1,
        data: data as Prisma.InputJsonValue,
        status: input.status,
      },
    });
  }

  async updateContent(type: ContentType, slug: string, body: unknown) {
    const input = parse(contentBody, body);
    const data = parse(contentSchemas[type] as z.ZodType<Record<string, unknown>>, input.data);
    if (slugOf(type, data) !== slug) {
      throw new BadRequestException({
        code: ERROR_CODES.VALIDATION,
        message: 'The id inside the content cannot be changed. Create a new item instead.',
      });
    }
    await this.getContent(type, slug);
    return this.prisma.contentItem.update({
      where: { type_slug: { type, slug } },
      data: { title: titleOf(type, data).slice(0, 300), level: levelOf(data), data: data as Prisma.InputJsonValue, status: input.status },
    });
  }

  async deleteContent(type: ContentType, slug: string) {
    await this.getContent(type, slug);
    await this.prisma.contentItem.delete({ where: { type_slug: { type, slug } } });
    return { deleted: slug };
  }

  // ── Words ─────────────────────────────────────────────────────────────────────────────────────

  async listWords(query: ListQuery) {
    const where: Prisma.WordWhereInput = {
      ...(query.level ? { level: query.level } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.q ? { lemma: { contains: query.q, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.word.findMany({
        where,
        orderBy: [{ lemma: 'asc' }],
        select: {
          id: true,
          lemma: true,
          partOfSpeech: true,
          level: true,
          status: true,
          updatedAt: true,
          meanings: { orderBy: { position: 'asc' }, take: 1, select: { bnMeaning: true } },
        },
        ...skipTake(query.page, query.pageSize),
      }),
      this.prisma.word.count({ where }),
    ]);
    return toPaginated(
      items.map(({ meanings, ...word }) => ({ ...word, bnMeaning: meanings[0]?.bnMeaning ?? '' })),
      total,
      query.page,
      query.pageSize,
    );
  }

  async getWord(id: string) {
    const word = await this.prisma.word.findUnique({
      where: { id },
      include: { meanings: { orderBy: { position: 'asc' } }, examples: { orderBy: { createdAt: 'asc' } } },
    });
    if (!word) throw notFound();
    return { word: dbWordToApp(word), status: word.status };
  }

  async saveWord(body: unknown, id?: string) {
    const input = parse(wordBody, body);
    if (id && input.word.id !== id) {
      throw new BadRequestException({ code: ERROR_CODES.VALIDATION, message: 'A word id cannot be changed' });
    }
    const { word, meanings, examples } = appWordToDb(input.word);
    const existing = await this.prisma.word.findUnique({ where: { id: word.id }, select: { id: true } });
    if (id && !existing) throw notFound();
    if (!id && existing) throw new ConflictException({ code: ERROR_CODES.CONFLICT, message: `"${word.id}" already exists` });
    await this.prisma.$transaction([
      this.prisma.word.upsert({
        where: { id: word.id },
        update: { ...word, status: input.status },
        create: { ...word, status: input.status },
      }),
      this.prisma.wordMeaning.deleteMany({ where: { wordId: word.id } }),
      this.prisma.wordExample.deleteMany({ where: { wordId: word.id } }),
      this.prisma.wordMeaning.createMany({ data: meanings.map((m) => ({ ...m, wordId: word.id })) }),
      this.prisma.wordExample.createMany({ data: examples.map((e) => ({ ...e, wordId: word.id, level: word.level })) }),
    ]);
    this.content.invalidateWords();
    return this.getWord(word.id);
  }

  async deleteWord(id: string) {
    const existing = await this.prisma.word.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw notFound();
    await this.prisma.word.delete({ where: { id } });
    this.content.invalidateWords();
    return { deleted: id };
  }

  // ── Shadowing and prompts ─────────────────────────────────────────────────────────────────────

  async listShadowing(query: ListQuery) {
    const where: Prisma.ShadowingSentenceWhereInput = {
      ...(query.level ? { level: query.level } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.q ? { text: { contains: query.q, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.shadowingSentence.findMany({ where, orderBy: { createdAt: 'asc' }, ...skipTake(query.page, query.pageSize) }),
      this.prisma.shadowingSentence.count({ where }),
    ]);
    return toPaginated(items, total, query.page, query.pageSize);
  }

  async saveShadowing(body: unknown, id?: string) {
    const { id: bodyId, status: itemStatus, durationMs, ...fields } = parse(shadowingBody, body);
    const data = { ...fields, status: itemStatus, durationMs: durationMs ?? 2600 + fields.text.length * 25 };
    if (id) {
      if (!(await this.prisma.shadowingSentence.findUnique({ where: { id } }))) throw notFound();
      return this.prisma.shadowingSentence.update({ where: { id }, data });
    }
    return this.prisma.shadowingSentence.create({ data: { ...(bodyId ? { id: bodyId } : {}), ...data } });
  }

  async deleteShadowing(id: string) {
    if (!(await this.prisma.shadowingSentence.findUnique({ where: { id } }))) throw notFound();
    await this.prisma.shadowingSentence.delete({ where: { id } });
    return { deleted: id };
  }

  async listPrompts(query: ListQuery) {
    const where: Prisma.SpeakingPromptWhereInput = {
      ...(query.level ? { level: query.level } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(query.q ? { prompt: { contains: query.q, mode: 'insensitive' } } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.speakingPrompt.findMany({ where, orderBy: { createdAt: 'asc' }, ...skipTake(query.page, query.pageSize) }),
      this.prisma.speakingPrompt.count({ where }),
    ]);
    return toPaginated(items, total, query.page, query.pageSize);
  }

  async savePrompt(body: unknown, id?: string) {
    const { id: bodyId, status: itemStatus, ...fields } = parse(promptBody, body);
    const data = { ...fields, status: itemStatus };
    if (id) {
      if (!(await this.prisma.speakingPrompt.findUnique({ where: { id } }))) throw notFound();
      return this.prisma.speakingPrompt.update({ where: { id }, data });
    }
    return this.prisma.speakingPrompt.create({ data: { ...(bodyId ? { id: bodyId } : {}), ...data } });
  }

  async deletePrompt(id: string) {
    if (!(await this.prisma.speakingPrompt.findUnique({ where: { id } }))) throw notFound();
    await this.prisma.speakingPrompt.delete({ where: { id } });
    return { deleted: id };
  }
}
