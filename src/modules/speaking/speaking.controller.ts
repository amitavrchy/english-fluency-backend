import { Controller, Get, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { hasProAccess } from '../../common/utils/content-gating.js';
import { sendGated } from '../../common/utils/gated-response.js';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard.js';
import { ListDrillsQueryDto, SpeakingContentQueryDto } from './speaking.dto.js';
import { SpeakingService } from './speaking.service.js';

/** First 30% of each collection is free; the rest come back as `locked: true` cards. */
@ApiTags('speaking')
@ApiBearerAuth()
@UseGuards(OptionalJwtAuthGuard)
@Controller('speaking')
export class SpeakingController {
  constructor(private readonly speaking: SpeakingService) {}

  @Get('shadowing')
  @ApiOperation({ summary: 'Sentences with reference audio to shadow' })
  async shadowing(
    @Query() query: SpeakingContentQueryDto,
    @CurrentUser() user: AuthUser | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return sendGated(res, await this.speaking.listShadowingSentences(query, hasProAccess(user)));
  }

  @Get('drills')
  @ApiOperation({ summary: 'Fluency drills (minimal pairs, tongue twisters, stress/rhythm...)' })
  async drills(
    @Query() query: ListDrillsQueryDto,
    @CurrentUser() user: AuthUser | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return sendGated(res, await this.speaking.listDrills(query, hasProAccess(user)));
  }

  @Get('prompts')
  @ApiOperation({ summary: 'Timed speaking prompts (prep time + speaking time)' })
  async prompts(
    @Query() query: SpeakingContentQueryDto,
    @CurrentUser() user: AuthUser | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return sendGated(res, await this.speaking.listPrompts(query, hasProAccess(user)));
  }
}
