import { Injectable } from '@nestjs/common';
import { DomainEvent } from '../../../common/events/payment-events';
import { EventPublisher } from './event-publisher.port';
import { OutboxEventHandlerRegistry } from './outbox-event-handler.registry';

@Injectable()
export class InProcessEventPublisher extends EventPublisher {
  constructor(private readonly registry: OutboxEventHandlerRegistry) {
    super();
  }

  async publish(event: DomainEvent): Promise<void> {
    const handlers = this.registry.handlersFor(event.type);
    await Promise.all(handlers.map((handler) => handler.handle(event)));
  }
}
