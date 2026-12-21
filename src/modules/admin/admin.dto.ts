import { Transform } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto.js';

const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

export const PAYMENT_STATUS_FILTERS = ['PENDING', 'APPROVED', 'REJECTED', 'ALL'] as const;
export type PaymentStatusFilter = (typeof PAYMENT_STATUS_FILTERS)[number];

export class AdminPaymentsQueryDto extends PaginationQueryDto {
  /** Defaults to ALL. */
  @IsOptional()
  @IsIn(PAYMENT_STATUS_FILTERS)
  status?: PaymentStatusFilter;
}

export class RejectPaymentDto {
  /** Shown to the learner, e.g. "TrxID not found in bKash statement". */
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  adminNote?: string;
}

export class AdminUsersQueryDto extends PaginationQueryDto {
  /** Search by email or name. */
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

export class UpdateMembershipDto {
  @IsIn(['FREE', 'PRO'])
  membershipTier: 'FREE' | 'PRO';

  /** PRO only: days from now until it expires (default 30). Ignored for FREE. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3650)
  days?: number;
}

export class UpdateSettingsDto {
  @Transform(trim)
  @IsOptional()
  @IsString()
  @Matches(/^\+?[0-9X][0-9X -]{5,28}$/, { message: 'bkashNumber must be a phone number' })
  bkashNumber?: string;

  /** Personal, Agent or Merchant. */
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  bkashAccountType?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100_000)
  monthlyPriceBdt?: number;
}
