import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export class RunReconciliationDto {
  @ApiProperty({ example: '2026-12-17' })
  @Matches(DATE_PATTERN, { message: 'date must be YYYY-MM-DD' })
  date: string;

  @ApiPropertyOptional({ example: 'electroco' })
  @IsOptional()
  @IsString()
  billerCode?: string;
}

export class DifferenceQueryDto {
  @ApiPropertyOptional({ enum: ['OPEN', 'REVIEWED'] })
  @IsOptional()
  @IsIn(['OPEN', 'REVIEWED'])
  reviewStatus?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  billerCode?: string;

  @ApiPropertyOptional({ example: '2026-12-17' })
  @IsOptional()
  @Matches(DATE_PATTERN, { message: 'date must be YYYY-MM-DD' })
  date?: string;
}

export class ReviewDifferenceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class ReconcileResultDto {
  @ApiProperty()
  billerCode: string;

  @ApiProperty()
  date: string;

  @ApiProperty({ enum: ['IMPORTED', 'ALREADY_IMPORTED'] })
  status: string;

  @ApiProperty()
  matched: number;

  @ApiProperty()
  differences: number;

  @ApiProperty()
  resolved: number;
}

export class DifferenceViewDto {
  @ApiProperty()
  id: string;

  @ApiProperty()
  billerCode: string;

  @ApiProperty()
  settlementDate: string;

  @ApiProperty()
  paymentRef: string;

  @ApiProperty({
    enum: [
      'PAYLINK_ONLY',
      'BILLER_ONLY',
      'AMOUNT_MISMATCH',
      'UNKNOWN_REFERENCE',
    ],
  })
  differenceType: string;

  @ApiProperty({ nullable: true })
  paylinkState: string | null;

  @ApiProperty({ nullable: true })
  paylinkAmount: string | null;

  @ApiProperty({ nullable: true })
  billerAmount: string | null;

  @ApiProperty({ enum: ['OPEN', 'REVIEWED'] })
  reviewStatus: string;

  @ApiProperty({ nullable: true })
  note: string | null;
}

export class BillerSectionDto {
  @ApiProperty()
  billerCode: string;

  @ApiProperty({ enum: ['FULLY_MATCHED', 'HAS_DIFFERENCES', 'FILE_MISSING'] })
  status: string;

  @ApiProperty()
  entryCount: number;

  @ApiProperty({ type: [DifferenceViewDto] })
  differences: DifferenceViewDto[];
}

export class ReconciliationReportDto {
  @ApiProperty()
  date: string;

  @ApiProperty({ type: [BillerSectionDto] })
  billers: BillerSectionDto[];
}
