import { Injectable } from '@nestjs/common';
import { BusinessRuleError } from '../../../common/domain/errors';
import { Money } from '../../../common/domain/money';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { DayBounds, PaymentStatsPort } from '../application/fraud-ports';

@Injectable()
export class UnavailablePaymentStatsAdapter extends PaymentStatsPort {
  async sumCompletedToday(
    _accountId: string,
    _day: DayBounds,
    _tx?: Tx,
  ): Promise<Money> {
    throw new BusinessRuleError(
      'PAYMENT_STATS_UNAVAILABLE',
      'Payment statistics are not available until P3 is wired',
    );
  }

  async countFundsHeldSince(
    _accountId: string,
    _since: Date,
    _tx?: Tx,
  ): Promise<number> {
    throw new BusinessRuleError(
      'PAYMENT_STATS_UNAVAILABLE',
      'Payment statistics are not available until P3 is wired',
    );
  }
}
