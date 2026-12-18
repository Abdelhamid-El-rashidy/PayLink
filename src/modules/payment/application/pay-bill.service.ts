import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Clock } from '../../../common/domain/clock';
import {
  DomainError,
  InsufficientFundsError,
  NotFoundError,
} from '../../../common/domain/errors';
import { Tx, UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import { FeePolicy, PaymentValidationService } from '../../fees-commissions';
import { PaymentState } from '../domain/payment-state';
import { IdempotencyService } from './idempotency.service';
import { BillerCatalogPort } from './ports/biller-catalog.port';
import { BillerGatewayPort } from './ports/biller-gateway.port';
import { PaymentRecord, PaymentRepository } from './ports/payment.repository';
import { WalletPort } from './ports/wallet.port';

export interface PayBillCommand {
  accountId: string;
  serviceId: string;
  subscriberRef: string;
  idempotencyKey: string;
  requestedAmount?: import('../../../common/domain/money').Money;
  agentAccountId?: string;
}

export type PayBillResult = {
  paymentId: string;
  paymentRef: string;
  state: PaymentState;
  billAmount: string;
  serviceFee: string;
  totalAmount: string;
  failureReason: string | null;
};

export type BillPaymentQuote = {
  billerId: string;
  serviceId: string;
  billAmount: string;
  serviceFee: string;
  totalAmount: string;
};

@Injectable()
export class PayBillService {
  constructor(
    private readonly uow: UnitOfWork,
    private readonly idempotency: IdempotencyService,
    private readonly catalog: BillerCatalogPort,
    private readonly gateway: BillerGatewayPort,
    private readonly feePolicy: FeePolicy,
    private readonly validation: PaymentValidationService,
    private readonly wallet: WalletPort,
    private readonly repository: PaymentRepository,
    private readonly clock: Clock,
  ) {}

  async inquire(cmd: {
    serviceId: string;
    subscriberRef: string;
    requestedAmount?: import('../../../common/domain/money').Money;
  }): Promise<BillPaymentQuote> {
    const service = await this.catalog.getService(cmd.serviceId);
    if (!service || !service.active) {
      throw new NotFoundError(
        'Service is not available',
        'SERVICE_NOT_AVAILABLE',
        { serviceId: cmd.serviceId },
      );
    }
    const inquiry = await this.gateway.inquire(
      service.billerId,
      cmd.subscriberRef,
      cmd.requestedAmount,
    );
    const quote = await this.feePolicy.quote({
      billerId: service.billerId,
      serviceType: service.serviceType,
      billAmount: inquiry.amountDue,
      now: this.clock.now(),
    });
    return {
      billerId: service.billerId,
      serviceId: cmd.serviceId,
      billAmount: quote.billAmount.toString(),
      serviceFee: quote.fee.toString(),
      totalAmount: quote.total.toString(),
    };
  }

  async pay(cmd: PayBillCommand): Promise<PayBillResult> {
    return this.uow.run(async (tx) => {
      const begin = await this.idempotency.begin(
        cmd.accountId,
        cmd.idempotencyKey,
        {
          serviceId: cmd.serviceId,
          subscriberRef: cmd.subscriberRef,
          requestedAmount: cmd.requestedAmount?.toString() ?? null,
        },
        tx,
      );

      if (begin.outcome === 'REPLAY') {
        const existing = begin.paymentId
          ? await this.repository.findById(begin.paymentId, tx)
          : null;
        if (!existing) {
          throw new NotFoundError('Payment not found', 'PAYMENT_NOT_FOUND');
        }
        return this.toResult(existing);
      }

      const service = await this.catalog.getService(cmd.serviceId);
      if (!service || !service.active) {
        throw new NotFoundError(
          'Service is not available',
          'SERVICE_NOT_AVAILABLE',
          { serviceId: cmd.serviceId },
        );
      }

      const inquiry = await this.gateway.inquire(
        service.billerId,
        cmd.subscriberRef,
        cmd.requestedAmount,
      );

      const quote = await this.feePolicy.quote({
        billerId: service.billerId,
        serviceType: service.serviceType,
        billAmount: inquiry.amountDue,
        now: this.clock.now(),
      });

      const now = this.clock.now();
      const paymentId = randomUUID();
      const paymentRef = `PL-${randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase()}`;

      const record: PaymentRecord = {
        id: paymentId,
        paymentRef,
        idempotencyKey: cmd.idempotencyKey,
        accountId: cmd.accountId,
        agentAccountId: cmd.agentAccountId ?? null,
        billerId: service.billerId,
        serviceId: cmd.serviceId,
        subscriberRef: cmd.subscriberRef,
        state: PaymentState.INITIATED,
        billAmount: quote.billAmount,
        serviceFee: quote.fee,
        totalAmount: quote.total,
        failureReason: null,
        retryCount: 0,
        nextRetryAt: null,
        createdAt: now,
        updatedAt: now,
      };
      await this.repository.insert(record, tx);

      try {
        await this.validation.assertPayable(
          { accountId: cmd.accountId, total: quote.total },
          tx,
        );
      } catch (err) {
        if (err instanceof DomainError) {
          return this.rejectAndComplete(
            record,
            err.message,
            begin.recordId,
            tx,
          );
        }
        throw err;
      }

      try {
        await this.wallet.hold(cmd.accountId, quote.total, paymentId, tx);
      } catch (err) {
        if (err instanceof InsufficientFundsError) {
          return this.rejectAndComplete(
            record,
            err.message,
            begin.recordId,
            tx,
          );
        }
        throw err;
      }

      await this.repository.updateState(
        paymentId,
        PaymentState.INITIATED,
        PaymentState.FUNDS_HELD,
        null,
        tx,
      );

      return this.completePayment(
        { ...record, state: PaymentState.FUNDS_HELD },
        begin.recordId,
        tx,
      );
    });
  }

  private async rejectAndComplete(
    record: PaymentRecord,
    reason: string,
    idempotencyRecordId: string,
    tx: Tx,
  ): Promise<PayBillResult> {
    await this.repository.updateState(
      record.id,
      PaymentState.INITIATED,
      PaymentState.REJECTED,
      reason,
      tx,
    );
    return this.completePayment(
      { ...record, state: PaymentState.REJECTED, failureReason: reason },
      idempotencyRecordId,
      tx,
    );
  }

  private async completePayment(
    record: PaymentRecord,
    idempotencyRecordId: string,
    tx: Tx,
  ): Promise<PayBillResult> {
    const result = this.toResult(record);
    await this.idempotency.complete(
      idempotencyRecordId,
      record.id,
      { ...result },
      tx,
    );
    return result;
  }

  private toResult(record: PaymentRecord): PayBillResult {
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
}
