import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ListDrillsQueryDto, SpeakingContentQueryDto } from './speaking.dto.js';
import { SpeakingService } from './speaking.service.js';

@ApiTags('speaking')
@Controller('speaking')
export class SpeakingController {
  constructor(private readonly speaking: SpeakingService) {}

  @Get('shadowing')
  @ApiOperation({ summary: 'Sentences with reference audio to shadow' })
  shadowing(@Query() query: SpeakingContentQueryDto) {
    return this.speaking.listShadowingSentences(query);
  }

  @Get('drills')
  @ApiOperation({ summary: 'Fluency drills (minimal pairs, tongue twisters, stress/rhythm...)' })
  drills(@Query() query: ListDrillsQueryDto) {
    return this.speaking.listDrills(query);
  }

  @Get('prompts')
  @ApiOperation({ summary: 'Timed speaking prompts (prep time + speaking time)' })
  prompts(@Query() query: SpeakingContentQueryDto) {
    return this.speaking.listPrompts(query);
  }
}
