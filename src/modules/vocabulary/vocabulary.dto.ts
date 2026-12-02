import { CefrLevel } from '../../generated/prisma/enums.js';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto.js';

export class ListWordsQueryDto extends PaginationQueryDto {
  /** Filter by CEFR level. */
  @IsOptional()
  @IsEnum(CefrLevel)
  level?: CefrLevel;

  /** Prefix search on the headword (case-insensitive). */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  q?: string;

  /** Only words in this word list (slug). */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  list?: string;
}
