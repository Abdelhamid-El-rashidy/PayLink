import { Injectable } from '@nestjs/common';
import { cairoDayBounds } from '../../../common/domain/cairo-time';
import { Clock } from '../../../common/domain/clock';
import {
  AccountBlockedError,
  AmountOutOfRangeError,
  DailyLimitExceededError,
  VelocityBlockedError,
} from '../../../common/domain/errors';
import { Money } from '../../../common/domain/money';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { LimitsConfig } from '../../../config/limits.config';
import { VerificationLevel } from '../../accounts-wallet/domain/enums';
import { AccountSecurityPort, PaymentStatsPort } from './fraud-ports';

export interface PaymentValidationInput {
  accountId: string;
  total: Money;
}

const VELOCITY_WINDOW_MS = 60_000;
const VELOCITY_MAX_FUNDS_HELD = 5;
const VELOCITY_BLOCK_MS = 10 * 60_000;

@Injectable()
export class PaymentValidationService {
  constructor(
    private readonly limits: LimitsConfig,
    private readonly accounts: AccountSecurityPort,
    private readonly stats: PaymentStatsPort,
    private readonly clock: Clock,
  ) {}

  async assertPayable(input: PaymentValidationInput, tx?: Tx): Promise<void> {
    const now = this.clock.now();
    const account = await this.accounts.getSecurityState(input.accountId, tx);

    if (account.status === 'BLOCKED') {
      throw new AccountBlockedError();
    }
    if (
      account.blockedUntil &&
      account.blockedUntil.getTime() > now.getTime()
    ) {
      throw new AccountBlockedError(account.blockedUntil);
    }

    const [min, max] = await Promise.all([
      this.limits.minSinglePayment(),
      this.limits.maxSinglePayment(),
    ]);
    if (input.total.lt(min) || input.total.gt(max)) {
      throw new AmountOutOfRangeError(
        min.toString(),
        max.toString(),
        input.total.toString(),
      );
    }

    const day = cairoDayBounds(now);
    const [used, limit] = await Promise.all([
      this.stats.sumCompletedToday(input.accountId, day, tx),
      this.limits.dailyLimit(account.verificationLevel as VerificationLevel),
    ]);
    if (used.add(input.total).gt(limit)) {
      throw new DailyLimitExceededError(
        limit.toString(),
        used.toString(),
        input.total.toString(),
      );
    }

    const since = new Date(now.getTime() - VELOCITY_WINDOW_MS);
    const recent = await this.stats.countFundsHeldSince(
      input.accountId,
      since,
      tx,
    );
    if (recent >= VELOCITY_MAX_FUNDS_HELD) {
      const until = new Date(now.getTime() + VELOCITY_BLOCK_MS);
      if (!tx) {
        throw new VelocityBlockedError(until);
      }
      await this.accounts.blockUntil(
        input.accountId,
        until,
        'VELOCITY_LIMIT',
        tx,
      );
      throw new VelocityBlockedError(until);
    }
  }
}
