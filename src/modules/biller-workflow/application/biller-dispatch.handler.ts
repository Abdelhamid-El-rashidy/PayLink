import { Injectable, Logger } from '@nestjs/common';
import {
  DomainEvent,
  PaymentEventPayload,
  PaymentEventType,
} from '../../../common/events/payment-events';
import { PaymentOutcomePort } from '../../../common/ports/payment.ports';
import { BillerBusyError, BillerGateway } from '../../biller-integration';
import {
  DeferEventError,
  OutboxEventHandler,
  OutboxEventHandlerRegistry,
} from '../../outbox';
import { BillerOutcomeApplier } from './biller-outcome.applier';
import { BillerWorkflowSettings } from './biller-workflow.settings';

@Injectable()
export class BillerDispatchHandler extends OutboxEventHandler {
  readonly eventTypes = [PaymentEventType.INITIATED];
  private readonly logger = new Logger(BillerDispatchHandler.name);

  constructor(
    registry: OutboxEventHandlerRegistry,
    private readonly gateway: BillerGateway,
    private readonly outcome: PaymentOutcomePort,
    private readonly applier: BillerOutcomeApplier,
    private readonly settings: BillerWorkflowSettings,
  ) {
    super(registry);
  }

  async handle(event: DomainEvent): Promise<void> {
    const payload = event.payload as PaymentEventPayload;
    try {
      await this.gateway.withCapacity(payload.billerCode, () =>
        this.dispatch(payload),
      );
    } catch (error) {
      if (error instanceof BillerBusyError) {
        throw new DeferEventError(this.settings.busyRetryDelayMs);
      }
      throw error;
    }
  }

  private async dispatch(payload: PaymentEventPayload): Promise<void> {
    const snapshot = await this.outcome.markSentToBiller(payload.paymentRef);
    if (!snapshot) {
      this.logger.debug(`Payment ${payload.paymentRef} already dispatched`);
      return;
    }
    if (!this.gateway.isAvailable(payload.billerCode)) {
      await this.outcome.fail(
        payload.paymentRef,
        {
          code: 'BILLER_UNAVAILABLE',
          message: 'The biller is currently not available',
        },
        'BILLER_RESPONSE',
      );
      return;
    }
    const result = await this.gateway.pay(payload.billerCode, {
      paymentRef: payload.paymentRef,
      subscriberRef: snapshot.subscriberRef,
      amount: snapshot.billAmount,
    });
    if (result.outcome === 'UNKNOWN') {
      await this.outcome.markUnknown(payload.paymentRef, result.cause);
      return;
    }
    if (result.outcome === 'PENDING') {
      this.logger.log(
        `Payment ${payload.paymentRef} accepted, waiting for the biller`,
      );
      return;
    }
    await this.applier.applyDefinitive(
      payload.paymentRef,
      result,
      'BILLER_RESPONSE',
    );
  }
}
