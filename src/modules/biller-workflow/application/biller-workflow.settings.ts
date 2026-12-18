import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  readNumber,
  readNumberList,
  readString,
} from '../../../common/infrastructure/env-readers';

@Injectable()
export class BillerWorkflowSettings {
  readonly requeryDelaysMinutes: number[];
  readonly requeryPollIntervalMs: number;
  readonly requeryBatchSize: number;
  readonly requeryLeaseMs: number;
  readonly inDoubtSweepIntervalMs: number;
  readonly inDoubtGraceMs: number;
  readonly busyRetryDelayMs: number;
  readonly topUpNetCallbackSecret: string;

  constructor(config: ConfigService) {
    this.requeryDelaysMinutes = readNumberList(
      config,
      'REQUERY_DELAYS_MINUTES',
      [1, 5, 15],
    );
    this.requeryPollIntervalMs = readNumber(
      config,
      'REQUERY_POLL_INTERVAL_MS',
      5000,
    );
    this.requeryBatchSize = readNumber(config, 'REQUERY_BATCH_SIZE', 20);
    this.requeryLeaseMs =
      readNumber(config, 'REQUERY_LEASE_SECONDS', 60) * 1000;
    this.inDoubtSweepIntervalMs = readNumber(
      config,
      'IN_DOUBT_SWEEP_INTERVAL_MS',
      30000,
    );
    this.inDoubtGraceMs = readNumber(config, 'IN_DOUBT_GRACE_MS', 30000);
    this.busyRetryDelayMs = readNumber(
      config,
      'BILLER_BUSY_RETRY_DELAY_MS',
      1000,
    );
    this.topUpNetCallbackSecret = readString(
      config,
      'TOPUPNET_CALLBACK_SECRET',
      'local-topupnet-secret',
    );
  }
}
