import { IsEnum, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto.js';
import { CefrLevel } from '../../generated/prisma/enums.js';

export class ListTopicsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(CefrLevel)
  level?: CefrLevel;
}

export class CheckAnswerDto {
  /** The learner's answer. */
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  answer: string;
}
