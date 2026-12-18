import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  readNumber,
  readString,
} from '../../../common/infrastructure/env-readers';

@Injectable()
export class ReconciliationSettings {
  readonly startTime: string;
  readonly checkIntervalMs: number;
  readonly unknownGraceMs: number;

  constructor(config: ConfigService) {
    this.startTime = readString(config, 'RECONCILIATION_START_TIME', '01:30');
    this.checkIntervalMs = readNumber(
      config,
      'RECONCILIATION_CHECK_INTERVAL_MS',
      60000,
    );
    this.unknownGraceMs =
      readNumber(config, 'RECON_UNKNOWN_GRACE_MINUTES', 60) * 60000;
  }
}
