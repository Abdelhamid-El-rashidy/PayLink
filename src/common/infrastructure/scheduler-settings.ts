import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readBoolean } from './env-readers';

@Injectable()
export class SchedulerSettings {
  readonly enabled: boolean;

  constructor(config: ConfigService) {
    const isTestRun = config.get<string>('NODE_ENV') === 'test';
    this.enabled = readBoolean(config, 'SCHEDULERS_ENABLED', !isTestRun);
  }
}
