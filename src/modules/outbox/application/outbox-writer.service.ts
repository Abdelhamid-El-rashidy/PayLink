import { Injectable } from '@nestjs/common';
import { Clock } from '../../../common/domain/clock';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { OutboxEventEntity } from '../infrastructure/outbox-event.entity';

export interface NewOutboxEvent {
  type: string;
  aggregateRef: string;
  payload: unknown;
}

@Injectable()
export class OutboxWriter {
  constructor(private readonly clock: Clock) {}

  async add(event: NewOutboxEvent, tx: Tx): Promise<void> {
    const now = this.clock.now();
    const repository = tx.getRepository(OutboxEventEntity);
    await repository.save(
      repository.create({
        eventType: event.type,
        aggregateRef: event.aggregateRef,
        payload: event.payload,
        createdAt: now,
        nextAttemptAt: now,
        attempts: 0,
      }),
    );
  }
}
