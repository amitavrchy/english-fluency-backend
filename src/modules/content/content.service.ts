import { Injectable, NotFoundException } from '@nestjs/common';
import { ERROR_CODES } from '../../common/constants/error-codes.js';
import { PrismaService } from '../../database/prisma/prisma.service.js';
import type { CefrLevel, ContentType } from '../../generated/prisma/enums.js';
import { dbWordToApp } from './word.mapping.js';

const WORD_INCLUDE = {
  meanings: { orderBy: { position: 'asc' as const } },
  examples: { orderBy: { createdAt: 'asc' as const } },
};

/** All published words change rarely; cache the full list briefly to keep /life/words/all cheap. */
const ALL_WORDS_TTL_MS = 60_000;

/** Read side of the life content (missions, phrases, stories…) in the shape the web app renders. */
@Injectable()
export class ContentService {
  private allWords: { at: number; data: unknown[] } | null = null;

  constructor(private readonly prisma: PrismaService) {}

  async list(type: ContentType, level?: CefrLevel) {
    const items = await this.prisma.contentItem.findMany({
      where: { type, status: 'PUBLISHED', ...(level ? { level } : {}) },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      select: { data: true },
    });
    return items.map((item) => item.data as Record<string, unknown>);
  }

  async get(type: ContentType, slug: string) {
    const item = await this.prisma.contentItem.findFirst({
      where: { type, slug, status: 'PUBLISHED' },
      select: { data: true },
    });
    if (!item) throw new NotFoundException({ code: ERROR_CODES.NOT_FOUND, message: 'Not found' });
    return item.data as Record<string, unknown>;
  }

  /** Phrase search over Bangla, romanised keywords, situation and English variants. */
  async searchPhrases(q?: string, mission?: string, level?: CefrLevel) {
    const phrases = await this.list('PHRASE', level);
    const needle = q?.trim().toLowerCase();
    return phrases.filter((phrase) => {
      if (mission && !(phrase.missionIds as string[] | undefined)?.includes(mission)) return false;
      if (!needle) return true;
      const haystack = [
        phrase.bn,
        phrase.situation,
        ...((phrase.roman as string[] | undefined) ?? []),
        ...((phrase.variants as { en: string }[] | undefined) ?? []).map((variant) => variant.en),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }

  async wordsByIds(ids: string[]) {
    const unique = [...new Set(ids)].slice(0, 500);
    const words = await this.prisma.word.findMany({
      where: { id: { in: unique }, status: 'PUBLISHED' },
      include: WORD_INCLUDE,
    });
    const byId = new Map(words.map((word) => [word.id, dbWordToApp(word)]));
    return unique.map((id) => byId.get(id)).filter(Boolean);
  }

  async allWordsList() {
    if (this.allWords && Date.now() - this.allWords.at < ALL_WORDS_TTL_MS) return this.allWords.data;
    const words = await this.prisma.word.findMany({
      where: { status: 'PUBLISHED' },
      include: WORD_INCLUDE,
      orderBy: [{ level: 'desc' }, { lemma: 'asc' }],
    });
    const data = words.map(dbWordToApp);
    this.allWords = { at: Date.now(), data };
    return data;
  }

  /** Called after admin edits so readers see changes immediately. */
  invalidateWords() {
    this.allWords = null;
  }
}
