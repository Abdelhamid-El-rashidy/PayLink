import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Clock } from '../../../common/domain/clock';
import { DomainEvent } from '../../../common/events/payment-events';
import { claimWithLease } from '../../../common/infrastructure/lease-claim';
import { PeriodicRunner } from '../../../common/infrastructure/periodic-runner';
import { SchedulerSettings } from '../../../common/infrastructure/scheduler-settings';
import {
  hasReachedMaxAttempts,
  outboxBackoffMs,
} from '../domain/outbox-backoff';
import { OutboxEventEntity } from '../infrastructure/outbox-event.entity';
import { DeferEventError } from './defer-event.error';
import { EventPublisher } from './event-publisher.port';
import { OutboxSettings } from './outbox.settings';

@Injectable()
export class OutboxRelay implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(OutboxRelay.name);
  private readonly inFlight = new Set<Promise<void>>();
  private readonly runner: PeriodicRunner;

  constructor(
    private readonly dataSource: DataSource,
    private readonly publisher: EventPublisher,
    private readonly clock: Clock,
    private readonly settings: OutboxSettings,
    private readonly schedulers: SchedulerSettings,
  ) {
    this.runner = new PeriodicRunner(
      'OutboxRelay',
      settings.pollIntervalMs,
      () => this.runOnce(),
    );
  }

  onModuleInit(): void {
    if (this.schedulers.enabled) this.runner.start();
  }

  async onModuleDestroy(): Promise<void> {
    this.runner.stop();
    await this.whenIdle();
  }

  async runOnce(): Promise<number> {
    const free = this.settings.concurrency - this.inFlight.size;
    if (free <= 0) return 0;
    const now = this.clock.now();
    const events = await claimWithLease(this.dataSource, OutboxEventEntity, {
      alias: 'e',
      where:
        'e.sentAt IS NULL AND e.deadAt IS NULL AND e.nextAttemptAt <= :now',
      params: { now },
      orderBy: 'e.createdAt',
      limit: Math.min(this.settings.batchSize, free),
      now,
      leaseUntil: new Date(now.getTime() + this.settings.leaseMs),
    });
    for (const event of events) {
      const work: Promise<void> = this.process(event).finally(() => {
        this.inFlight.delete(work);
      });
      this.inFlight.add(work);
    }
    return events.length;
  }

  async whenIdle(): Promise<void> {
    while (this.inFlight.size > 0) {
      await Promise.allSettled([...this.inFlight]);
    }
  }

  private async process(event: OutboxEventEntity): Promise<void> {
    const repository = this.dataSource.getRepository(OutboxEventEntity);
    try {
      await this.publisher.publish(this.toDomainEvent(event));
      await repository.update(event.id, {
        sentAt: this.clock.now(),
        lockedUntil: null,
      });
    } catch (error) {
      await this.recordFailure(event, error);
    }
  }

  private async recordFailure(
    event: OutboxEventEntity,
    error: unknown,
  ): Promise<void> {
    const repository = this.dataSource.getRepository(OutboxEventEntity);
    const now = this.clock.now();
    if (error instanceof DeferEventError) {
      await repository.update(event.id, {
        nextAttemptAt: new Date(now.getTime() + error.delayMs),
        lockedUntil: null,
      });
      return;
    }
    const attempts = event.attempts + 1;
    const message = error instanceof Error ? error.message : String(error);
    const dead = hasReachedMaxAttempts(attempts, this.settings.maxAttempts);
    this.logger.warn(
      `Event ${event.eventType} ${event.aggregateRef} failed (attempt ${attempts}): ${message}`,
    );
    if (dead) {
      this.logger.error(
        `Event ${event.id} ${event.eventType} ${event.aggregateRef} moved to dead letter`,
      );
    }
    await repository.update(event.id, {
      attempts,
      lastError: message.slice(0, 500),
      lockedUntil: null,
      deadAt: dead ? now : null,
      nextAttemptAt: new Date(
        now.getTime() + outboxBackoffMs(attempts, this.settings.backoffCapMs),
      ),
    });
  }

  private toDomainEvent(event: OutboxEventEntity): DomainEvent {
    return {
      id: event.id,
      type: event.eventType,
      aggregateRef: event.aggregateRef,
      payload: event.payload,
      createdAt: event.createdAt,
    };
  }
}
