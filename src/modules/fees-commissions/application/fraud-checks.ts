import {
  AccountBlockedError,
  AmountOutOfRangeError,
  BadRequestError,
  DailyLimitExceededError,
  VelocityBlockedError,
} from '../../../common/domain/errors';
import { cairoDayBounds } from '../../../common/domain/cairo-time';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { LimitsConfig } from '../../../config/limits.config';
import { VerificationLevel } from '../../accounts-wallet';
import {
  AccountSecurityPort,
  AccountSecurityState,
  PaymentStatsPort,
} from './fraud-ports';
import type { PaymentValidationInput } from './payment-validation.service';

const VELOCITY_WINDOW_MS = 60_000;
const VELOCITY_MAX_FUNDS_HELD = 5;
const VELOCITY_BLOCK_MS = 10 * 60_000;

export interface FraudContext {
  input: PaymentValidationInput;
  now: Date;
  account: AccountSecurityState;
  limits: LimitsConfig;
  accounts: AccountSecurityPort;
  stats: PaymentStatsPort;
  tx?: Tx;
}

export interface FraudCheck {
  check(ctx: FraudContext): Promise<void>;
}

export abstract class ChainedFraudCheck implements FraudCheck {
  private next?: FraudCheck;

  setNext(next: FraudCheck): void {
    this.next = next;
  }

  protected async continue(ctx: FraudContext): Promise<void> {
    if (this.next) await this.next.check(ctx);
  }

  abstract check(ctx: FraudContext): Promise<void>;
}

export class BlockedAccountCheck extends ChainedFraudCheck {
  async check(ctx: FraudContext): Promise<void> {
    if (
      ctx.account.status === 'BLOCKED' ||
      (ctx.account.blockedUntil &&
        ctx.account.blockedUntil.getTime() > ctx.now.getTime())
    ) {
      throw new AccountBlockedError(ctx.account.blockedUntil ?? undefined);
    }
    await this.continue(ctx);
  }
}

export class AmountBoundsCheck extends ChainedFraudCheck {
  async check(ctx: FraudContext): Promise<void> {
    const [min, max] = await Promise.all([
      ctx.limits.minSinglePayment(),
      ctx.limits.maxSinglePayment(),
    ]);
    if (ctx.input.total.lt(min) || ctx.input.total.gt(max)) {
      throw new AmountOutOfRangeError(
        min.toString(),
        max.toString(),
        ctx.input.total.toString(),
      );
    }
    await this.continue(ctx);
  }
}

export class DailyLimitCheck extends ChainedFraudCheck {
  async check(ctx: FraudContext): Promise<void> {
    const [used, limit] = await Promise.all([
      ctx.stats.sumCompletedToday(
        ctx.input.accountId,
        cairoDayBounds(ctx.now),
        ctx.tx,
      ),
      ctx.limits.dailyLimit(ctx.account.verificationLevel as VerificationLevel),
    ]);
    if (used.add(ctx.input.total).gt(limit)) {
      throw new DailyLimitExceededError(
        limit.toString(),
        used.toString(),
        ctx.input.total.toString(),
      );
    }
    await this.continue(ctx);
  }
}

export class VelocityCheck extends ChainedFraudCheck {
  async check(ctx: FraudContext): Promise<void> {
    const since = new Date(ctx.now.getTime() - VELOCITY_WINDOW_MS);
    const recent = await ctx.stats.countFundsHeldSince(
      ctx.input.accountId,
      since,
      ctx.tx,
    );
    if (recent >= VELOCITY_MAX_FUNDS_HELD) {
      if (!ctx.tx) {
        throw new BadRequestError(
          'Transaction required to persist a velocity block',
          'MISSING_TRANSACTION',
        );
      }
      const until = new Date(ctx.now.getTime() + VELOCITY_BLOCK_MS);
      await ctx.accounts.blockUntil(
        ctx.input.accountId,
        until,
        'VELOCITY_LIMIT',
        ctx.tx,
      );
      throw new VelocityBlockedError(until);
    }
    await this.continue(ctx);
  }
}
