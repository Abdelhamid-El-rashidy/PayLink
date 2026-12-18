import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { PaymentRecord } from '../application/ports/payment.repository';
import { PaymentState } from '../domain/payment-state';

export class ListPaymentsQueryDto {
  @ApiProperty({ required: false, default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiProperty({ required: false, default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number = 20;
}

export class PaymentDetailsDto {
  @ApiProperty({ example: '22222222-2222-4222-8222-222222222222' })
  paymentId: string;

  @ApiProperty({ example: 'PL-A1B2C3D4E5F6' })
  paymentRef: string;

  @ApiProperty({ enum: PaymentState, example: PaymentState.COMPLETED })
  state: PaymentState;

  @ApiProperty({ example: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb' })
  billerId: string;

  @ApiProperty({ example: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc' })
  serviceId: string;

  @ApiProperty({ example: '1234567890' })
  subscriberRef: string;

  @ApiProperty({ example: '350.00' })
  billAmount: string;

  @ApiProperty({ example: '2.50' })
  serviceFee: string;

  @ApiProperty({ example: '352.50' })
  totalAmount: string;

  @ApiProperty({ type: String, nullable: true, example: null })
  failureReason: string | null;

  @ApiProperty({ example: '2026-12-17T20:00:00.000Z' })
  createdAt: string;

  @ApiProperty({ example: '2026-12-17T20:00:01.000Z' })
  updatedAt: string;
}

export class SupportPaymentDetailsDto extends PaymentDetailsDto {
  @ApiProperty({ type: [Object] })
  stateHistory: Array<{
    fromState: PaymentState | null;
    toState: PaymentState;
    reason: string | null;
    createdAt: Date;
  }>;

  @ApiProperty({ type: [Object] })
  ledgerEntries: Array<{
    type: string;
    amount: string;
    referenceId: string;
    createdAt: Date;
  }>;
}

export class PaymentListResponseDto {
  @ApiProperty({ type: [PaymentDetailsDto] })
  items: PaymentDetailsDto[];

  @ApiProperty({ example: 42 })
  total: number;

  @ApiProperty({ example: 1 })
  page: number;

  @ApiProperty({ example: 20 })
  pageSize: number;
}

export function toPaymentDetailsDto(record: PaymentRecord): PaymentDetailsDto {
  return {
    paymentId: record.id,
    paymentRef: record.paymentRef,
    state: record.state,
    billerId: record.billerId,
    serviceId: record.serviceId,
    subscriberRef: record.subscriberRef,
    billAmount: record.billAmount.toString(),
    serviceFee: record.serviceFee.toString(),
    totalAmount: record.totalAmount.toString(),
    failureReason: record.failureReason,
    createdAt: record.createdAt.toISOString(),
    updatedAt: record.updatedAt.toISOString(),
  };
}
