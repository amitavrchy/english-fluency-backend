import { IsEnum, IsInt, IsNumber, IsOptional, Min } from 'class-validator';
import { WordLearningState } from '../../generated/prisma/enums.js';

export class PreviewScheduleDto {
  @IsOptional()
  @IsEnum(WordLearningState)
  state: WordLearningState = 'NEW';

  @IsOptional()
  @IsNumber()
  @Min(1.3)
  easeFactor: number = 2.5;

  @IsOptional()
  @IsInt()
  @Min(0)
  intervalDays: number = 0;

  @IsOptional()
  @IsInt()
  @Min(0)
  repetitions: number = 0;

  @IsOptional()
  @IsInt()
  @Min(0)
  lapses: number = 0;
}
