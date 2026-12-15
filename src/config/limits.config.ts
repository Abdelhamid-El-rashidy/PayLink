import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Money } from '../common/domain/money';
import { VerificationLevel } from '../modules/accounts-wallet/domain/enums';

/**
 * Port for business limits. Consumers (wallet top-ups, fraud chain, payment validation) depend on this
 * abstraction only. T0 ships an env-backed implementation; P2's T5 replaces the binding with a
 * DB-backed store so admins can change values without redeploying (FR-24). Methods are async for that reason.
 */
export abstract class LimitsConfig {
  abstract dailyLimit(level: VerificationLevel): Promise<Money>;
  abstract minSinglePayment(): Promise<Money>;
  abstract maxSinglePayment(): Promise<Money>;
}

@Injectable()
export class EnvLimitsConfig extends LimitsConfig {
  constructor(private readonly config: ConfigService) {
    super();
  }

  async dailyLimit(level: VerificationLevel): Promise<Money> {
    const key =
      level === VerificationLevel.VERIFIED
        ? 'DAILY_LIMIT_VERIFIED'
        : 'DAILY_LIMIT_BASIC';
    return Money.of(this.config.getOrThrow<string>(key));
  }
  async minSinglePayment(): Promise<Money> {
    return Money.of(this.config.getOrThrow<string>('MIN_SINGLE_PAYMENT'));
  }
  async maxSinglePayment(): Promise<Money> {
    return Money.of(this.config.getOrThrow<string>('MAX_SINGLE_PAYMENT'));
  }
}
