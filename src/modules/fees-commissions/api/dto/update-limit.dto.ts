import { IsIn, Matches } from 'class-validator';

export const LIMIT_KEYS = [
  'DAILY_LIMIT_BASIC',
  'DAILY_LIMIT_VERIFIED',
  'MIN_SINGLE_PAYMENT',
  'MAX_SINGLE_PAYMENT',
] as const;

export class UpdateLimitDto {
  @IsIn(LIMIT_KEYS)
  key: (typeof LIMIT_KEYS)[number];

  @Matches(/^\d+(\.\d{1,2})?$/)
  value: string;
}
