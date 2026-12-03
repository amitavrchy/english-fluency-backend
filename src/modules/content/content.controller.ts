import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import type { CefrLevel } from '../../generated/prisma/enums.js';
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

/** Learning content for the web app: missions, phrases, practice calls, stories and more. */
@ApiTags('life')
@Controller('life')
export class ContentController {
  constructor(private readonly content: ContentService) {}

  @Get('missions')
  @ApiOperation({ summary: 'Missions with their daily steps' })
  missions() {
    return this.content.list('MISSION');
  }

  @Get('phrases')
  @ApiOperation({ summary: 'Phrase finder: search Bangla/Banglish/English, filter by mission and level' })
  phrases(@Query() query: PhraseQueryDto) {
    return this.content.searchPhrases(query.q, query.mission, query.level);
  }

  @Get('rehearsals')
  @ApiOperation({ summary: 'Practice calls' })
  rehearsals(@Query() query: LevelQueryDto) {
    return this.content.list('REHEARSAL', query.level);
  }

  @Get('rehearsals/:id')
  rehearsal(@Param('id') id: string) {
    return this.content.get('REHEARSAL', id);
  }

  @Get('fixes')
  @ApiOperation({ summary: 'Red pen: common Banglish mistakes and fixes' })
  fixes(@Query() query: LevelQueryDto) {
    return this.content.list('FIX', query.level);
  }

  @Get('stories')
  @ApiOperation({ summary: 'Stories with English words woven into Bangla' })
  stories(@Query() query: LevelQueryDto) {
    return this.content.list('STORY', query.level);
  }

  @Get('stories/:id')
  story(@Param('id') id: string) {
    return this.content.get('STORY', id);
  }

  @Get('story-series')
  @ApiOperation({ summary: 'Story library series, in reading order' })
  storySeries(@Query() query: LevelQueryDto) {
    return this.content.list('STORY_SERIES', query.level);
  }

  @Get('sound-pairs')
  @ApiOperation({ summary: 'Minimal pairs for listening drills' })
  soundPairs(@Query() query: LevelQueryDto) {
    return this.content.list('SOUND_PAIR', query.level);
  }

  @Get('placement')
  @ApiOperation({ summary: 'Vocabulary-size placement test' })
  placement() {
    return this.content.get('PLACEMENT', 'default');
  }

  @Get('grammar-lessons/:slug')
  @ApiOperation({ summary: 'Full grammar lesson with rules, examples, mistakes and quiz' })
  grammarLesson(@Param('slug') slug: string) {
    return this.content.get('GRAMMAR_LESSON', slug);
  }

  @Get('words')
  @ApiOperation({ summary: 'Words by id (comma-separated), in the web app shape' })
  words(@Query() query: WordIdsQueryDto) {
    return this.content.wordsByIds(query.ids.split(',').map((id) => id.trim()).filter(Boolean));
  }

  @Get('words/all')
  @ApiOperation({ summary: 'Every published word, in the web app shape' })
  allWords() {
    return this.content.allWordsList();
  }
}
