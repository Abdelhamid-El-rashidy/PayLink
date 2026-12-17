import { IsBoolean, IsUUID, Matches } from 'class-validator';

export class UpsertPromotionDto {
  @IsUUID()
  billerId: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  startDate: string;

  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  endDate: string;

  @IsBoolean()
  active: boolean;
}
