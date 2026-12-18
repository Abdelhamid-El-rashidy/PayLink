import { OnModuleInit } from '@nestjs/common';
import { DomainEvent } from '../../../common/events/payment-events';
import { OutboxEventHandlerRegistry } from './outbox-event-handler.registry';

export abstract class OutboxEventHandler implements OnModuleInit {
  abstract readonly eventTypes: readonly string[];

  constructor(private readonly registry: OutboxEventHandlerRegistry) {}

  onModuleInit(): void {
    this.registry.register(this);
  }

  abstract handle(event: DomainEvent): Promise<void>;
}
