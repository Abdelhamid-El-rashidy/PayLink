import { Injectable, Logger } from '@nestjs/common';
import { Clock } from '../../../common/domain/clock';
import { UnitOfWork } from '../../../common/infrastructure/unit-of-work';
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
            { serviceFee: current.serviceFee },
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
