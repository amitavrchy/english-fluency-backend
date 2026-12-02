import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ListWordsQueryDto } from './vocabulary.dto.js';
import { VocabularyService } from './vocabulary.service.js';

@ApiTags('vocabulary')
@Controller('vocabulary')
export class VocabularyController {
  constructor(private readonly vocabulary: VocabularyService) {}

  @Get('words')
  @ApiOperation({ summary: 'List published words (most frequent first)' })
  listWords(@Query() query: ListWordsQueryDto) {
    return this.vocabulary.listWords(query);
  }

  @Get('words/:id')
  @ApiOperation({ summary: 'Word with all meanings (Bangla + English), examples and relations' })
  getWord(@Param('id') id: string) {
    return this.vocabulary.getWord(id);
  }

  @Get('lists')
  @ApiOperation({ summary: 'Curated word lists' })
  listWordLists() {
    return this.vocabulary.listWordLists();
  }
}
