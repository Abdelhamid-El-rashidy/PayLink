import { Injectable, Logger } from '@nestjs/common';
import { Clock } from '../../../common/domain/clock';
import { NotFoundError } from '../../../common/domain/errors';
import { UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import { PaymentState } from '../domain/payment-state';
import { BillerTimeoutError } from '../domain/payment.errors';
import { nextRetryAt } from '../domain/retry-schedule';
import {
  BillerGatewayPort,
  BillerPayResult,
} from './ports/biller-gateway.port';
import { PaymentRecord, PaymentRepository } from './ports/payment.repository';
import { WalletPort } from './ports/wallet.port';

type GatewayOutcome = BillerPayResult | { outcome: 'TIMEOUT' };

@Injectable()
export class PaymentProcessor {
  private readonly logger = new Logger(PaymentProcessor.name);

  constructor(
    private readonly uow: UnitOfWork,
    private readonly gateway: BillerGatewayPort,
    private readonly wallet: WalletPort,
    private readonly repository: PaymentRepository,
    private readonly clock: Clock,
  ) {}

  async process(paymentId: string): Promise<void> {
    const payment = await this.uow.run(
      async (tx): Promise<PaymentRecord | null> => {
        const current = await this.repository.findById(paymentId, tx);
        if (!current) {
          throw new NotFoundError('Payment not found', 'PAYMENT_NOT_FOUND', {
            paymentId,
          });
        }
        if (current.state !== PaymentState.FUNDS_HELD) {
          return null;
        }
        await this.repository.updateState(
          current.id,
          PaymentState.FUNDS_HELD,
          PaymentState.SENT_TO_BILLER,
          null,
          tx,
        );
        return current;
      },
    );

    if (!payment) {
      return;
    }

    const gatewayOutcome = await this.callGateway(payment);

    await this.uow.run(async (tx) => {
      switch (gatewayOutcome.outcome) {
        case 'CONFIRMED': {
          // TODO: pass agentCommission and agentAccountId when agent commission is handled
          await this.wallet.captureHold(
            payment.totalAmount,
            payment.id,
            { serviceFee: payment.serviceFee },
            tx,
          );
          await this.repository.updateState(
            payment.id,
            PaymentState.SENT_TO_BILLER,
            PaymentState.COMPLETED,
            null,
            tx,
          );
          break;
        }
        case 'REFUSED': {
          const reason = gatewayOutcome.reason ?? 'Biller refused';
          await this.wallet.releaseHold(
            payment.accountId,
            payment.totalAmount,
            payment.id,
            tx,
          );
          await this.repository.updateState(
            payment.id,
            PaymentState.SENT_TO_BILLER,
            PaymentState.FAILED,
            reason,
            tx,
          );
          await this.repository.updateState(
            payment.id,
            PaymentState.FAILED,
            PaymentState.REFUNDED,
            reason,
            tx,
          );
          break;
        }
        case 'ACCEPTED_PENDING':
          break;
        case 'TIMEOUT': {
          await this.repository.updateState(
            payment.id,
            PaymentState.SENT_TO_BILLER,
            PaymentState.UNKNOWN,
            'Biller timeout',
            tx,
          );
          await this.repository.scheduleRetry(
            payment.id,
            0,
            nextRetryAt(this.clock.now(), 0),
            tx,
          );
          break;
        }
      }
    });
  }

  private async callGateway(payment: PaymentRecord): Promise<GatewayOutcome> {
    try {
      return await this.gateway.pay(
        payment.billerId,
        payment.paymentRef,
        payment.subscriberRef,
        payment.billAmount,
      );
    } catch (err) {
      if (!(err instanceof BillerTimeoutError)) {
        this.logger.error(
          `Biller gateway call failed for payment ${payment.id}`,
          err instanceof Error ? err.stack : String(err),
        );
      }
      return { outcome: 'TIMEOUT' };
    }
  }
}
