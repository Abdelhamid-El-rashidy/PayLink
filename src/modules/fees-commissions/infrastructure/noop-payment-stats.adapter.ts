import { Injectable } from '@nestjs/common';
import { Money } from '../../../common/domain/money';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { DayBounds, PaymentStatsPort } from '../application/fraud-ports';

@Injectable()
export class NoopPaymentStatsAdapter extends PaymentStatsPort {
  async sumCompletedToday(
    _accountId: string,
    _day: DayBounds,
    _tx?: Tx,
  ): Promise<Money> {
    return Money.zero();
  }

  async countFundsHeldSince(
    _accountId: string,
    _since: Date,
    _tx?: Tx,
  ): Promise<number> {
    return 0;
  }
}
