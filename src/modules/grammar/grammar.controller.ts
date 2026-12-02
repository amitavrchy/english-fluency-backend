import { Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CheckAnswerDto, ListTopicsQueryDto } from './grammar.dto.js';
import { GrammarService } from './grammar.service.js';

@ApiTags('grammar')
@Controller('grammar')
export class GrammarController {
  constructor(private readonly grammar: GrammarService) {}

  @Get('topics')
  @ApiOperation({ summary: 'Grammar topics by CEFR level' })
  topics(@Query() query: ListTopicsQueryDto) {
    return this.grammar.listTopics(query);
  }

  @Get('topics/:slug')
  @ApiOperation({ summary: 'A topic with English + Bangla explanation and its exercises' })
  topic(@Param('slug') slug: string) {
    return this.grammar.getTopic(slug);
  }

  @Post('exercises/:id/check')
  @HttpCode(200)
  @ApiOperation({ summary: 'Check an answer (rule-based, no AI)' })
  check(@Param('id') id: string, @Body() body: CheckAnswerDto) {
    return this.grammar.checkAnswer(id, body.answer);
  }
}
