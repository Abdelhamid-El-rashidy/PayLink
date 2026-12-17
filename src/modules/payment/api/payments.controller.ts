import { Body, Controller, HttpStatus, Post, Res } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Response } from 'express';
import { CurrentUser } from '../../../common/api/current-user.decorator';
import { Roles } from '../../../common/api/roles.decorator';
import { UnauthenticatedError } from '../../../common/domain/errors';
import { AuthenticatedUser } from '../../auth/domain/auth.types';
import { Role } from '../../auth/domain/role.enum';
import { PayBillService } from '../application/pay-bill.service';
import { PaymentProcessor } from '../application/payment-processor.service';
import {
  PaymentRecord,
  PaymentRepository,
} from '../application/ports/payment.repository';
import { PaymentState } from '../domain/payment-state';
import { PayBillDto, PaymentResponseDto } from './payment.dto';

@ApiTags('payments')
@ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly payBill: PayBillService,
    private readonly processor: PaymentProcessor,
    private readonly repository: PaymentRepository,
  ) {}

  @Post()
  @Roles(Role.CUSTOMER, Role.AGENT)
  @ApiOperation({ summary: 'Initiate a bill payment and hold funds' })
  @ApiResponse({ status: 201, type: PaymentResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid request payload' })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 403, description: 'Forbidden for current role' })
  @ApiResponse({
    status: 404,
    description: 'Service unavailable or bill not found',
  })
  @ApiResponse({
    status: 409,
    description: 'Idempotency conflict or in flight',
  })
  @ApiResponse({
    status: 422,
    type: PaymentResponseDto,
    description: 'Payment rejected by validation or insufficient funds',
  })
  async pay(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: PayBillDto,
    @Res({ passthrough: true }) res: Response,
  ): Promise<PaymentResponseDto> {
    const accountId = this.requireAccountId(user);
    const result = await this.payBill.pay({
      accountId,
      serviceId: dto.serviceId,
      subscriberRef: dto.subscriberRef,
      idempotencyKey: dto.idempotencyKey,
    });

    if (result.state === PaymentState.FUNDS_HELD) {
      await this.processor.process(result.paymentId);
      const updated = await this.repository.findById(result.paymentId);
      if (updated) {
        return this.toResponseDto(updated);
      }
    }

    if (result.state === PaymentState.REJECTED) {
      res.status(HttpStatus.UNPROCESSABLE_ENTITY);
    }

    return result;
  }

  private toResponseDto(record: PaymentRecord): PaymentResponseDto {
    return {
      paymentId: record.id,
      paymentRef: record.paymentRef,
      state: record.state,
      billAmount: record.billAmount.toString(),
      serviceFee: record.serviceFee.toString(),
      totalAmount: record.totalAmount.toString(),
      failureReason: record.failureReason,
    };
  }

  private requireAccountId(user: AuthenticatedUser): string {
    if (!user.accountId) {
      throw new UnauthenticatedError('Authenticated user is missing accountId');
    }
    return user.accountId;
  }
}
