import { Injectable } from '@nestjs/common';
import { Clock } from '../../../common/domain/clock';
import { Money } from '../../../common/domain/money';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { LimitsConfig } from '../../../config/limits.config';
import { AccountSecurityPort, PaymentStatsPort } from './fraud-ports';
import {
  AmountBoundsCheck,
  BlockedAccountCheck,
  DailyLimitCheck,
  FraudCheck,
  FraudContext,
  VelocityCheck,
} from './fraud-checks';

export interface PaymentValidationInput {
  accountId: string;
  total: Money;
}

@Injectable()
export class PaymentValidationService {
  private readonly chain: FraudCheck;

  constructor(
    private readonly limits: LimitsConfig,
    private readonly accounts: AccountSecurityPort,
    private readonly stats: PaymentStatsPort,
    private readonly clock: Clock,
  ) {
    const blocked = new BlockedAccountCheck();
    const bounds = new AmountBoundsCheck();
    const daily = new DailyLimitCheck();
    const velocity = new VelocityCheck();
    blocked.setNext(bounds);
    bounds.setNext(daily);
    daily.setNext(velocity);
    this.chain = blocked;
  }

  async assertPayable(input: PaymentValidationInput, tx?: Tx): Promise<void> {
    const now = this.clock.now();
    const account = await this.accounts.getSecurityState(input.accountId, tx);
    const ctx: FraudContext = {
      input,
      now,
      account,
      limits: this.limits,
      accounts: this.accounts,
      stats: this.stats,
      tx,
    };
    await this.chain.check(ctx);
  }
}
