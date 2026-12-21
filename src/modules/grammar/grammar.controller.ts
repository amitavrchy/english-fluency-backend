import { Body, Controller, Get, HttpCode, Param, Post, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { hasProAccess } from '../../common/utils/content-gating.js';
import { sendGated } from '../../common/utils/gated-response.js';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard.js';
import { CheckAnswerDto, ListTopicsQueryDto } from './grammar.dto.js';
import { GrammarService } from './grammar.service.js';

/** First 30% of topics are free; the rest need Pro. */
@ApiTags('grammar')
@ApiBearerAuth()
@UseGuards(OptionalJwtAuthGuard)
@Controller('grammar')
export class GrammarController {
  constructor(private readonly grammar: GrammarService) {}

  @Get('topics')
  @ApiOperation({ summary: 'Grammar topics by CEFR level' })
  async topics(
    @Query() query: ListTopicsQueryDto,
    @CurrentUser() user: AuthUser | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return sendGated(res, await this.grammar.listTopics(query, hasProAccess(user)));
  }

  @Get('topics/:slug')
  @ApiOperation({ summary: 'A topic with English + Bangla explanation and its exercises' })
  @ApiForbiddenResponse({ description: 'PRO_REQUIRED: outside the free 30% and the reader is not Pro' })
  topic(@Param('slug') slug: string, @CurrentUser() user?: AuthUser) {
    return this.grammar.getTopic(slug, hasProAccess(user));
  }

  @Post('exercises/:id/check')
  @HttpCode(200)
  @ApiOperation({ summary: 'Check an answer (rule-based, no AI)' })
  check(@Param('id') id: string, @Body() body: CheckAnswerDto) {
    return this.grammar.checkAnswer(id, body.answer);
  }
}
