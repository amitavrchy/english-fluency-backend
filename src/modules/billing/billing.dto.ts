import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length, Matches } from 'class-validator';

export class BkashSubmitDto {
  /** bKash TrxID from the payment SMS/app. Trimmed and uppercased; 4–80 letters, digits or dashes. */
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @IsString()
  @Length(4, 80)
  @Matches(/^[A-Z0-9-]+$/, { message: 'transactionId may contain only letters, digits and dashes' })
  transactionId: string;

  /** The bKash number the money was sent from. */
  @Transform(({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() || undefined : value))
  @IsOptional()
  @IsString()
  @Length(6, 30)
  @Matches(/^\+?[0-9][0-9 -]*$/, { message: 'senderPhone must be a phone number' })
  senderPhone?: string;
}
