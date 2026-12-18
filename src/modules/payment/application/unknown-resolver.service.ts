import { Injectable, Logger, Optional } from '@nestjs/common';
import { Clock } from '../../../common/domain/clock';
import {
  PaymentEventPayload,
  PaymentEventType,
} from '../../../common/events/payment-events';
import { UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { OutboxWriter } from '../../outbox';
import { BillerCatalogQuery } from '../../biller-catalog';
import { calculateAgentCommission } from '../../fees-commissions';
import { PaymentState } from '../domain/payment-state';
import { nextRetryAt } from '../domain/retry-schedule';
import {
  BillerGatewayPort,
  BillerQueryResult,
} from './ports/biller-gateway.port';
import { PaymentRecord, PaymentRepository } from './ports/payment.repository';
import { WalletPort } from './ports/wallet.port';

@Injectable()
export class UnknownResolver {
  private readonly logger = new Logger(UnknownResolver.name);

  constructor(
    private readonly uow: UnitOfWork,
    private readonly gateway: BillerGatewayPort,
    private readonly wallet: WalletPort,
    private readonly repository: PaymentRepository,
    private readonly clock: Clock,
    @Optional() private readonly outbox?: OutboxWriter,
    @Optional() private readonly catalog?: BillerCatalogQuery,
  ) {}

  async resolveOne(paymentId: string): Promise<void> {
    const payment = await this.uow.run(
      async (tx): Promise<PaymentRecord | null> => {
        const current = await this.repository.findById(paymentId, tx);
        if (!current || current.state !== PaymentState.UNKNOWN) {
          return null;
        }
        return current;
      },
    );

    if (!payment) {
      return;
    }

    const queryResult = await this.queryGateway(payment);

    await this.uow.run(async (tx) => {
      const current = await this.repository.findById(payment.id, tx);
      if (!current || current.state !== PaymentState.UNKNOWN) {
        return;
      }

      switch (queryResult.outcome) {
        case 'CONFIRMED': {
          await this.wallet.captureHold(
            current.totalAmount,
            current.id,
            {
              serviceFee: current.serviceFee,
              agentCommission: calculateAgentCommission(
                current.serviceFee,
                Boolean(current.agentAccountId),
              ),
              agentAccountId: current.agentAccountId ?? undefined,
            },
            tx,
          );
          await this.repository.updateState(
            current.id,
            PaymentState.UNKNOWN,
            PaymentState.COMPLETED,
            null,
            tx,
          );
          await this.repository.scheduleRetry(
            current.id,
            current.retryCount,
            null,
            tx,
          );
          await this.writePaymentEvent(
            PaymentEventType.COMPLETED,
            current,
            PaymentState.COMPLETED,
            undefined,
            tx,
          );
          break;
        }
        case 'REFUSED': {
          const reason = queryResult.reason ?? 'Biller refused';
          await this.wallet.releaseHold(
            current.accountId,
            current.totalAmount,
            current.id,
            tx,
          );
          await this.repository.updateState(
            current.id,
            PaymentState.UNKNOWN,
            PaymentState.FAILED,
            reason,
            tx,
          );
          await this.writePaymentEvent(
            PaymentEventType.FAILED,
            current,
            PaymentState.FAILED,
            reason,
            tx,
          );
          await this.repository.updateState(
            current.id,
            PaymentState.FAILED,
            PaymentState.REFUNDED,
            reason,
            tx,
          );
          break;
        }
        case 'NOT_FOUND':
        case 'PENDING': {
          const newCount = current.retryCount + 1;
          await this.repository.scheduleRetry(
            current.id,
            newCount,
            nextRetryAt(this.clock.now(), newCount),
            tx,
          );
          break;
        }
      }
    });
  }

  private async writePaymentEvent(
    type: string,
    payment: PaymentRecord,
    state: PaymentState,
    failureReason: string | undefined,
    tx: Tx,
  ): Promise<void> {
    if (!this.outbox || !this.catalog) return;
    const biller = (await this.catalog.listActiveBillers()).find(
      (item) => item.billerId === payment.billerId,
    );
    const billerName = biller?.name ?? 'Biller';
    const payload: PaymentEventPayload = {
      paymentRef: payment.paymentRef,
      accountId: payment.accountId,
      billerCode: billerName.toLowerCase().replace(/[^a-z0-9]/g, ''),
      billerName,
      subscriberRef: payment.subscriberRef,
      billAmount: payment.billAmount.toString(),
      serviceFee: payment.serviceFee.toString(),
      totalAmount: payment.totalAmount.toString(),
      state,
      ...(failureReason ? { failureReason } : {}),
    };
    await this.outbox.add(
      { type, aggregateRef: payment.paymentRef, payload },
      tx,
    );
  }

  private async queryGateway(
    payment: PaymentRecord,
  ): Promise<BillerQueryResult> {
    try {
      return await this.gateway.queryPayment(
        payment.billerId,
        payment.paymentRef,
      );
    } catch (err) {
      this.logger.error(
        `Biller queryPayment failed for payment ${payment.id}`,
        err instanceof Error ? err.stack : String(err),
      );
      return { outcome: 'PENDING' };
    }
  }
}
