import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto.js';
import { CefrLevel, SpeakingDrillType } from '../../generated/prisma/enums.js';

export class SpeakingContentQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(CefrLevel)
  level?: CefrLevel;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  topic?: string;
}

export class ListDrillsQueryDto extends SpeakingContentQueryDto {
  @IsOptional()
  @IsEnum(SpeakingDrillType)
  type?: SpeakingDrillType;
}
