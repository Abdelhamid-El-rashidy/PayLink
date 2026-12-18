import { Injectable } from '@nestjs/common';
import type { OutboxEventHandler } from './outbox-event-handler';

@Injectable()
export class OutboxEventHandlerRegistry {
  private readonly handlers: OutboxEventHandler[] = [];

  register(handler: OutboxEventHandler): void {
    if (!this.handlers.includes(handler)) this.handlers.push(handler);
  }

  handlersFor(eventType: string): OutboxEventHandler[] {
    return this.handlers.filter((handler) =>
      handler.eventTypes.includes(eventType),
    );
  }
}
