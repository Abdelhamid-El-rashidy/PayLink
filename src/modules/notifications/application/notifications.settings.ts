import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  readList,
  readNumber,
  readNumberList,
} from '../../../common/infrastructure/env-readers';
import { NotificationChannel } from '../domain/notification-channel';

@Injectable()
export class NotificationsSettings {
  readonly enabledChannels: NotificationChannel[];
  readonly failingChannels: NotificationChannel[];
  readonly retryDelaysSeconds: number[];
  readonly pollIntervalMs: number;
  readonly batchSize: number;
  readonly leaseMs: number;

  constructor(config: ConfigService) {
    this.enabledChannels = toChannels(
      readList(config, 'NOTIFICATION_CHANNELS_ENABLED', ['SMS', 'PUSH']),
    );
    this.failingChannels = toChannels(
      readList(config, 'NOTIFICATION_FAILING_CHANNELS', []),
    );
    this.retryDelaysSeconds = readNumberList(
      config,
      'NOTIFICATION_RETRY_DELAYS_SECONDS',
      [10, 60, 300],
    );
    this.pollIntervalMs = readNumber(
      config,
      'NOTIFICATION_POLL_INTERVAL_MS',
      2000,
    );
    this.batchSize = readNumber(config, 'NOTIFICATION_BATCH_SIZE', 50);
    this.leaseMs = readNumber(config, 'NOTIFICATION_LEASE_SECONDS', 60) * 1000;
  }
}

function toChannels(names: string[]): NotificationChannel[] {
  return names
    .map((name) => name.toUpperCase())
    .filter((name): name is NotificationChannel =>
      (Object.values(NotificationChannel) as string[]).includes(name),
    );
}
