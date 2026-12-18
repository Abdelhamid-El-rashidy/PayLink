import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readNumber } from '../../../common/infrastructure/env-readers';

@Injectable()
export class OutboxSettings {
  readonly pollIntervalMs: number;
  readonly batchSize: number;
  readonly concurrency: number;
  readonly leaseMs: number;
  readonly maxAttempts: number;
  readonly backoffCapMs: number;

  constructor(config: ConfigService) {
    this.pollIntervalMs = readNumber(config, 'OUTBOX_POLL_INTERVAL_MS', 200);
    this.batchSize = readNumber(config, 'OUTBOX_BATCH_SIZE', 200);
    this.concurrency = readNumber(config, 'OUTBOX_CONCURRENCY', 300);
    this.leaseMs = readNumber(config, 'OUTBOX_LEASE_SECONDS', 60) * 1000;
    this.maxAttempts = readNumber(config, 'OUTBOX_MAX_ATTEMPTS', 15);
    this.backoffCapMs =
      readNumber(config, 'OUTBOX_BACKOFF_CAP_SECONDS', 60) * 1000;
  }
}
