import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const MONEY = /^\d+(\.\d{1,2})?$/;

export class CardTopUpDto {
  @ApiProperty({ example: '500.00' })
  @IsString()
  @Matches(MONEY, {
    message: 'amount must be a decimal string with at most 2 decimals',
  })
  amount: string;

  @ApiProperty({ example: 'topup-2026-12-14-001' })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  idempotencyKey: string;

  @ApiProperty({
    example: '4242424242424242',
    description:
      'Simulated card token; tokens ending in 0002 or DECLINE are refused',
  })
  @IsString()
  @MinLength(1)
  cardToken: string;
}

export class AgentCashTopUpDto {
  @ApiProperty({
    example: '9e7f0c2a-0b7e-4f36-9a2b-6c1f9d3a0001',
    description: 'Customer account whose wallet receives the cash top-up',
  })
  @IsUUID()
  customerAccountId: string;

  @ApiProperty({ example: '500.00' })
  @IsString()
  @Matches(MONEY, {
    message: 'amount must be a decimal string with at most 2 decimals',
  })
  amount: string;

  @ApiProperty({ example: 'agent-topup-2026-12-14-001' })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  idempotencyKey: string;
}

export class HistoryQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;
}
