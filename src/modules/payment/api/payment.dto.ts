import { ApiProperty } from '@nestjs/swagger';
import {
  IsDecimal,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PaymentState } from '../domain/payment-state';

export class PayBillDto {
  @ApiProperty({ example: '11111111-1111-4111-8111-111111111111' })
  @IsUUID()
  serviceId: string;

  @ApiProperty({
    required: false,
    description: 'Customer account paid for by an agent',
  })
  @IsOptional()
  @IsUUID()
  customerAccountId?: string;

  @ApiProperty({ example: '1234567890', maxLength: 64 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  subscriberRef: string;

  @ApiProperty({ example: 'idem-2026-12-17-001', maxLength: 128 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  idempotencyKey: string;

  @ApiProperty({ required: false, example: '100.00' })
  @IsOptional()
  @IsDecimal({ decimal_digits: '0,2', force_decimal: false })
  requestedAmount?: string;
}

export class BillInquiryDto {
  @ApiProperty({ example: '11111111-1111-4111-8111-111111111111' })
  @IsUUID()
  serviceId: string;

  @ApiProperty({ example: '1234567890', maxLength: 64 })
  @IsString()
  @IsNotEmpty()
  @MaxLength(64)
  subscriberRef: string;

  @ApiProperty({ required: false, example: '100.00' })
  @IsOptional()
  @IsDecimal({ decimal_digits: '0,2', force_decimal: false })
  requestedAmount?: string;
}

export class PaymentResponseDto {
  @ApiProperty({ example: '22222222-2222-4222-8222-222222222222' })
  paymentId: string;

  @ApiProperty({ example: 'PL-A1B2C3D4E5F6' })
  paymentRef: string;

  @ApiProperty({ enum: PaymentState, example: PaymentState.FUNDS_HELD })
  state: PaymentState;

  @ApiProperty({ example: '350.00' })
  billAmount: string;

  @ApiProperty({ example: '2.50' })
  serviceFee: string;

  @ApiProperty({ example: '352.50' })
  totalAmount: string;

  @ApiProperty({ type: String, nullable: true, example: null })
  failureReason: string | null;
}
