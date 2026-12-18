import { Injectable } from '@nestjs/common';
import {
  DomainEvent,
  PaymentEventPayload,
  PaymentEventType,
} from '../../../common/events/payment-events';
import { OutboxEventHandler, OutboxEventHandlerRegistry } from '../../outbox';
import { RequeryService } from './requery.service';

@Injectable()
export class RequeryScheduleHandler extends OutboxEventHandler {
  readonly eventTypes = [PaymentEventType.UNKNOWN];

  constructor(
    registry: OutboxEventHandlerRegistry,
    private readonly requery: RequeryService,
  ) {
    super(registry);
  }

  async handle(event: DomainEvent): Promise<void> {
    const payload = event.payload as PaymentEventPayload;
    await this.requery.schedule(payload.paymentRef);
  }
}
