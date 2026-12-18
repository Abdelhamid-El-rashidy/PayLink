import { Injectable } from '@nestjs/common';
import {
  DomainEvent,
  PaymentEventType,
} from '../../../common/events/payment-events';
import { OutboxEventHandler, OutboxEventHandlerRegistry } from '../../outbox';
import { NotificationService } from './notification.service';

@Injectable()
export class PaymentNotificationHandler extends OutboxEventHandler {
  readonly eventTypes = [
    PaymentEventType.COMPLETED,
    PaymentEventType.FAILED,
    PaymentEventType.UNKNOWN,
    PaymentEventType.REFUNDED,
  ];

  constructor(
    registry: OutboxEventHandlerRegistry,
    private readonly notifications: NotificationService,
  ) {
    super(registry);
  }

  async handle(event: DomainEvent): Promise<void> {
    await this.notifications.enqueueForPaymentEvent(event);
  }
}
