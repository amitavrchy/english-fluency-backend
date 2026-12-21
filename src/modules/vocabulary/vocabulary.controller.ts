import { Controller, Get, Param, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { hasProAccess } from '../../common/utils/content-gating.js';
import { sendGated } from '../../common/utils/gated-response.js';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard.js';
import { ListWordsQueryDto } from './vocabulary.dto.js';
import { VocabularyService } from './vocabulary.service.js';

/** First 30% of words (most frequent first) are free; the rest need Pro. */
@ApiTags('vocabulary')
@ApiBearerAuth()
@UseGuards(OptionalJwtAuthGuard)
@Controller('vocabulary')
export class VocabularyController {
  constructor(private readonly vocabulary: VocabularyService) {}

  @Get('words')
  @ApiOperation({ summary: 'List published words (most frequent first); meta has freeLimit and requiresUpgrade' })
  async listWords(
    @Query() query: ListWordsQueryDto,
    @CurrentUser() user: AuthUser | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return sendGated(res, await this.vocabulary.listWords(query, hasProAccess(user)));
  }

  @Get('words/:id')
  @ApiOperation({ summary: 'Word with all meanings (Bangla + English), examples and relations' })
  @ApiForbiddenResponse({ description: 'PRO_REQUIRED: outside the free 30% and the reader is not Pro' })
  getWord(@Param('id') id: string, @CurrentUser() user?: AuthUser) {
    return this.vocabulary.getWord(id, hasProAccess(user));
  }

  @Get('lists')
  @ApiOperation({ summary: 'Curated word lists' })
  async listWordLists(@CurrentUser() user: AuthUser | undefined, @Res({ passthrough: true }) res: Response) {
    return sendGated(res, await this.vocabulary.listWordLists(hasProAccess(user)));
  }
}
