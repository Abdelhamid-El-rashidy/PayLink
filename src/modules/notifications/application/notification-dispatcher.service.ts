import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Clock } from '../../../common/domain/clock';
import { claimWithLease } from '../../../common/infrastructure/lease-claim';
import { PeriodicRunner } from '../../../common/infrastructure/periodic-runner';
import { SchedulerSettings } from '../../../common/infrastructure/scheduler-settings';
import {
  NotificationChannel,
  NotificationState,
} from '../domain/notification-channel';
import { NotificationRetryPolicy } from '../domain/notification-retry-policy';
import { NotificationEntity } from '../infrastructure/notification.entity';
import {
  NOTIFICATION_CHANNEL_SENDERS,
  NotificationChannelSender,
} from './notification-channel-sender.port';
import { NotificationsSettings } from './notifications.settings';

@Injectable()
export class NotificationDispatcher implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationDispatcher.name);
  private readonly senders = new Map<string, NotificationChannelSender>();
  private readonly policy: NotificationRetryPolicy;
  private readonly runner: PeriodicRunner;

  constructor(
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
    private readonly settings: NotificationsSettings,
    private readonly schedulers: SchedulerSettings,
    @Inject(NOTIFICATION_CHANNEL_SENDERS)
    senders: NotificationChannelSender[],
  ) {
    senders.forEach((sender) => this.senders.set(sender.channel, sender));
    this.policy = new NotificationRetryPolicy(settings.retryDelaysSeconds);
    this.runner = new PeriodicRunner(
      'NotificationDispatcher',
      settings.pollIntervalMs,
      () => this.runOnce(),
    );
  }

  onModuleInit(): void {
    if (this.schedulers.enabled) this.runner.start();
  }

  onModuleDestroy(): void {
    this.runner.stop();
  }

  async runOnce(): Promise<number> {
    const now = this.clock.now();
    const due = await claimWithLease(this.dataSource, NotificationEntity, {
      alias: 'n',
      where: "n.state = 'PENDING' AND n.nextAttemptAt <= :now",
      params: { now },
      orderBy: 'n.nextAttemptAt',
      limit: this.settings.batchSize,
      now,
      leaseUntil: new Date(now.getTime() + this.settings.leaseMs),
    });
    await Promise.all(due.map((notification) => this.deliver(notification)));
    return due.length;
  }

  private async deliver(notification: NotificationEntity): Promise<void> {
    const repository = this.dataSource.getRepository(NotificationEntity);
    const sender = this.senders.get(
      notification.channel as NotificationChannel,
    );
    try {
      if (!sender)
        throw new Error(`No sender for channel ${notification.channel}`);
      await sender.send({
        notificationId: notification.id,
        recipient: notification.recipient,
        subject: notification.subject,
        body: notification.body,
      });
      await repository.update(notification.id, {
        state: NotificationState.DELIVERED,
        deliveredAt: this.clock.now(),
        lockedUntil: null,
        lastError: null,
      });
    } catch (error) {
      await this.recordFailure(notification, error);
    }
  }

  private async recordFailure(
    notification: NotificationEntity,
    error: unknown,
  ): Promise<void> {
    const repository = this.dataSource.getRepository(NotificationEntity);
    const message = error instanceof Error ? error.message : String(error);
    const decision = this.policy.next(notification.retryCount);
    if (decision.retry) {
      await repository.update(notification.id, {
        retryCount: notification.retryCount + 1,
        nextAttemptAt: new Date(this.clock.now().getTime() + decision.delayMs),
        lockedUntil: null,
        lastError: message.slice(0, 500),
      });
      return;
    }
    this.logger.warn(
      `Notification ${notification.id} (${notification.channel}) marked undelivered: ${message}`,
    );
    await repository.update(notification.id, {
      state: NotificationState.UNDELIVERED,
      lockedUntil: null,
      lastError: message.slice(0, 500),
    });
  }
}
