import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import {
  SUPPORT_REASON_MAX_LENGTH,
  SUPPORT_REFERENCE_MAX_LENGTH,
} from '../domain/support-action';

export class ConfirmOtpDto {
  @ApiProperty({ example: '123456' })
  @IsString()
  @Length(6, 6)
  @Matches(/^\d{6}$/, { message: 'code must be a 6-digit OTP' })
  code: string;
}

export class SupportAccountParamsDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID('4')
  accountId: string;
}

export class BlockAccountDto {
  @ApiProperty({ example: 'Suspected account takeover' })
  @IsString()
  @Matches(/\S/, { message: 'reason must not be blank' })
  @MaxLength(SUPPORT_REASON_MAX_LENGTH)
  reason: string;

  @ApiPropertyOptional({ example: 'SUP-1234' })
  @IsOptional()
  @IsString()
  @Matches(/\S/, { message: 'referenceId must not be blank' })
  @MaxLength(SUPPORT_REFERENCE_MAX_LENGTH)
  referenceId?: string;
}

export class UnblockAccountDto {
  @ApiPropertyOptional({ example: 'Fraud review completed' })
  @IsOptional()
  @IsString()
  @Matches(/\S/, { message: 'reason must not be blank' })
  @MaxLength(SUPPORT_REASON_MAX_LENGTH)
  reason?: string;

  @ApiPropertyOptional({ example: 'SUP-1234' })
  @IsOptional()
  @IsString()
  @Matches(/\S/, { message: 'referenceId must not be blank' })
  @MaxLength(SUPPORT_REFERENCE_MAX_LENGTH)
  referenceId?: string;
}
