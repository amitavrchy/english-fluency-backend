import { Controller, Get, Param, Query, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiForbiddenResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import type { Response } from 'express';
import { hasProAccess } from '../../common/utils/content-gating.js';
import { sendGated as send } from '../../common/utils/gated-response.js';
import type { CefrLevel, ContentType } from '../../generated/prisma/enums.js';
import type { AuthUser } from '../auth/auth-user.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard.js';
import { ContentService } from './content.service.js';

const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] as const;

class LevelQueryDto {
  @IsOptional()
  @IsEnum(LEVELS)
  level?: CefrLevel;
}

class PhraseQueryDto extends LevelQueryDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  mission?: string;
}

class WordIdsQueryDto {
  @IsString()
  @MaxLength(20_000)
  ids!: string;
}

const PRO_403 = 'PRO_REQUIRED: outside the free 30% and the reader is not Pro';

/**
 * Learning content for the web app: missions, phrases, practice calls, stories and more.
 * Guests and FREE learners get the first 30% of every collection; lists still return every item
 * (so existing callers keep working) but items beyond the free part come back as lock cards with
 * `locked: true`. Headers X-Content-Free-Limit / X-Content-Total / X-Content-Requires-Upgrade
 * describe the split.
 */
@ApiTags('life')
@ApiBearerAuth()
@UseGuards(OptionalJwtAuthGuard)
@Controller('life')
export class ContentController {
  constructor(private readonly content: ContentService) {}

  private async gatedList(type: ContentType, user: AuthUser | undefined, res: Response, level?: CefrLevel) {
    const result = await this.content.listGated(type, hasProAccess(user), (_doc, itemLevel) => !level || itemLevel === level);
    return send(res, result);
  }

  @Get('missions')
  @ApiOperation({ summary: 'Missions with their daily steps' })
  missions(@CurrentUser() user: AuthUser | undefined, @Res({ passthrough: true }) res: Response) {
    return this.gatedList('MISSION', user, res);
  }

  @Get('phrases')
  @ApiOperation({ summary: 'Phrase finder: search Bangla/Banglish/English, filter by mission and level' })
  async phrases(
    @Query() query: PhraseQueryDto,
    @CurrentUser() user: AuthUser | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return send(res, await this.content.searchPhrases(query.q, query.mission, query.level, hasProAccess(user)));
  }

  @Get('rehearsals')
  @ApiOperation({ summary: 'Practice calls' })
  rehearsals(
    @Query() query: LevelQueryDto,
    @CurrentUser() user: AuthUser | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.gatedList('REHEARSAL', user, res, query.level);
  }

  @Get('rehearsals/:id')
  @ApiForbiddenResponse({ description: PRO_403 })
  rehearsal(@Param('id') id: string, @CurrentUser() user?: AuthUser) {
    return this.content.getGated('REHEARSAL', id, hasProAccess(user));
  }

  @Get('fixes')
  @ApiOperation({ summary: 'Red pen: common Banglish mistakes and fixes' })
  fixes(
    @Query() query: LevelQueryDto,
    @CurrentUser() user: AuthUser | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.gatedList('FIX', user, res, query.level);
  }

  @Get('stories')
  @ApiOperation({ summary: 'Stories with English words woven into Bangla' })
  stories(
    @Query() query: LevelQueryDto,
    @CurrentUser() user: AuthUser | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.gatedList('STORY', user, res, query.level);
  }

  @Get('stories/:id')
  @ApiForbiddenResponse({ description: PRO_403 })
  story(@Param('id') id: string, @CurrentUser() user?: AuthUser) {
    return this.content.getGated('STORY', id, hasProAccess(user));
  }

  @Get('story-series')
  @ApiOperation({ summary: 'Story library series, in reading order' })
  storySeries(
    @Query() query: LevelQueryDto,
    @CurrentUser() user: AuthUser | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.gatedList('STORY_SERIES', user, res, query.level);
  }

  @Get('sound-pairs')
  @ApiOperation({ summary: 'Minimal pairs for listening drills' })
  soundPairs(
    @Query() query: LevelQueryDto,
    @CurrentUser() user: AuthUser | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.gatedList('SOUND_PAIR', user, res, query.level);
  }

  @Get('placement')
  @ApiOperation({ summary: 'Vocabulary-size placement test (always free)' })
  placement() {
    return this.content.get('PLACEMENT', 'default');
  }

  @Get('grammar-lessons/:slug')
  @ApiOperation({ summary: 'Full grammar lesson with rules, examples, mistakes and quiz' })
  @ApiForbiddenResponse({ description: PRO_403 })
  grammarLesson(@Param('slug') slug: string, @CurrentUser() user?: AuthUser) {
    return this.content.getGated('GRAMMAR_LESSON', slug, hasProAccess(user));
  }

  @Get('words')
  @ApiOperation({ summary: 'Words by id (comma-separated), in the web app shape' })
  async words(
    @Query() query: WordIdsQueryDto,
    @CurrentUser() user: AuthUser | undefined,
    @Res({ passthrough: true }) res: Response,
  ) {
    const ids = query.ids.split(',').map((id) => id.trim()).filter(Boolean);
    return send(res, await this.content.wordsByIds(ids, hasProAccess(user)));
  }

  @Get('words/all')
  @ApiOperation({ summary: 'Every published word, in the web app shape' })
  async allWords(@CurrentUser() user: AuthUser | undefined, @Res({ passthrough: true }) res: Response) {
    return send(res, await this.content.allWordsList(hasProAccess(user)));
  }
}
