import { Module } from '@nestjs/common';
import { SchedulerSettings } from '../../common/infrastructure/scheduler-settings';
import { EventPublisher } from './application/event-publisher.port';
import { InProcessEventPublisher } from './application/in-process-event.publisher';
import { OutboxEventHandlerRegistry } from './application/outbox-event-handler.registry';
import { OutboxRelay } from './application/outbox-relay.service';
import { OutboxWriter } from './application/outbox-writer.service';
import { OutboxSettings } from './application/outbox.settings';

@Module({
  providers: [
    SchedulerSettings,
    OutboxSettings,
    OutboxEventHandlerRegistry,
    { provide: EventPublisher, useClass: InProcessEventPublisher },
    OutboxWriter,
    OutboxRelay,
  ],
  exports: [OutboxWriter, OutboxEventHandlerRegistry, OutboxRelay],
})
export class OutboxModule {}
