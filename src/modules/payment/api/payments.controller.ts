import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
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
import { BadRequestError } from '../../../common/domain/errors';
import { AuthenticatedUser } from '../../auth/domain/auth.types';
import { Role } from '../../auth/domain/role.enum';
import { PayBillService } from '../application/pay-bill.service';
import { PaymentProcessor } from '../application/payment-processor.service';
import { PaymentQueryService } from '../application/payment-query.service';
import {
  PaymentRecord,
  PaymentRepository,
} from '../application/ports/payment.repository';
import { PaymentState } from '../domain/payment-state';
import { Money } from '../../../common/domain/money';
import {
  ListPaymentsQueryDto,
  PaymentDetailsDto,
  PaymentListResponseDto,
  toPaymentDetailsDto,
} from './payment-query.dto';
import { BillInquiryDto, PayBillDto, PaymentResponseDto } from './payment.dto';

@ApiTags('payments')
@ApiBearerAuth()
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly payBill: PayBillService,
    private readonly processor: PaymentProcessor,
    private readonly repository: PaymentRepository,
    private readonly queries: PaymentQueryService,
  ) {}

  @Post('inquiry')
  @Roles(Role.CUSTOMER, Role.AGENT)
  @ApiOperation({
    summary: 'Inquire a bill and return its fee and total before payment',
  })
  @ApiResponse({ status: 201, description: 'Bill amount and payment quote' })
  async inquire(@Body() dto: BillInquiryDto) {
    return this.payBill.inquire({
      serviceId: dto.serviceId,
      subscriberRef: dto.subscriberRef,
      requestedAmount: dto.requestedAmount
        ? Money.of(dto.requestedAmount)
        : undefined,
    });
  }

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
    const isAgent = user.role === Role.AGENT;
    if (isAgent && !dto.customerAccountId) {
      throw new BadRequestError(
        'customerAccountId is required for agent payments',
        'CUSTOMER_ACCOUNT_REQUIRED',
      );
    }
    const accountId = isAgent
      ? dto.customerAccountId!
      : this.requireAccountId(user);
    const result = await this.payBill.pay({
      accountId,
      serviceId: dto.serviceId,
      subscriberRef: dto.subscriberRef,
      idempotencyKey: dto.idempotencyKey,
      agentAccountId: isAgent ? this.requireAccountId(user) : undefined,
      requestedAmount: dto.requestedAmount
        ? Money.of(dto.requestedAmount)
        : undefined,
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

  @Get()
  @Roles(Role.CUSTOMER, Role.AGENT)
  @ApiOperation({ summary: 'List paginated payments for the current account' })
  @ApiResponse({ status: 200, type: PaymentListResponseDto })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 403, description: 'Forbidden for current role' })
  @ApiResponse({ status: 404, description: 'Not found' })
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ListPaymentsQueryDto,
  ): Promise<PaymentListResponseDto> {
    const accountId = this.requireAccountId(user);
    const page = await this.queries.listForCustomer(
      accountId,
      query.page ?? 1,
      query.pageSize ?? 20,
    );
    return {
      items: page.items.map(toPaymentDetailsDto),
      total: page.total,
      page: page.page,
      pageSize: page.pageSize,
    };
  }

  @Get(':id')
  @Roles(Role.CUSTOMER, Role.AGENT)
  @ApiOperation({
    summary: 'Get details for a single payment owned by account',
  })
  @ApiResponse({ status: 200, type: PaymentDetailsDto })
  @ApiResponse({ status: 401, description: 'Authentication required' })
  @ApiResponse({ status: 403, description: 'Forbidden for current role' })
  @ApiResponse({ status: 404, description: 'Payment not found' })
  async getById(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PaymentDetailsDto> {
    const accountId = this.requireAccountId(user);
    const record = await this.queries.getForCustomer(accountId, id);
    return toPaymentDetailsDto(record);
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
