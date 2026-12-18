import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  readNumber,
  readString,
} from '../../../common/infrastructure/env-readers';

@Injectable()
export class BillerIntegrationSettings {
  readonly timeoutMs: number;
  readonly maxConcurrency: number;
  readonly electroCoBaseUrl: string;
  readonly aquaCoBaseUrl: string;
  readonly topUpNetBaseUrl: string;
  readonly topUpNetCallbackUrl: string;
  readonly topUpNetPendingDeadlineMs: number;

  constructor(config: ConfigService) {
    this.timeoutMs = readNumber(config, 'BILLER_TIMEOUT_MS', 10000);
    this.maxConcurrency = readNumber(config, 'BILLER_MAX_CONCURRENCY', 150);
    this.electroCoBaseUrl = readString(
      config,
      'ELECTROCO_BASE_URL',
      'http://localhost:4001',
    );
    this.aquaCoBaseUrl = readString(
      config,
      'AQUACO_BASE_URL',
      'http://localhost:4002',
    );
    this.topUpNetBaseUrl = readString(
      config,
      'TOPUPNET_BASE_URL',
      'http://localhost:4003',
    );
    this.topUpNetCallbackUrl = readString(
      config,
      'TOPUPNET_CALLBACK_URL',
      'http://localhost:3000/callbacks/topupnet',
    );
    this.topUpNetPendingDeadlineMs =
      readNumber(config, 'TOPUPNET_PENDING_DEADLINE_MINUTES', 15) * 60000;
  }
}
