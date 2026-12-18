import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Money } from '../../../common/domain/money';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { DayBounds, PaymentStatsPort } from '../application/fraud-ports';

@Injectable()
export class SqlPaymentStatsAdapter extends PaymentStatsPort {
  constructor(private readonly dataSource: DataSource) {
    super();
  }

  async sumCompletedToday(
    accountId: string,
    day: DayBounds,
    tx?: Tx,
  ): Promise<Money> {
    const manager = tx ?? this.dataSource.manager;
    const rows = await manager.query(
      `SELECT COALESCE(SUM(total_amount), 0)::text AS total
         FROM payment
        WHERE account_id = $1
          AND state = 'COMPLETED'
          AND created_at >= $2
          AND created_at < $3`,
      [accountId, day.start, day.end],
    );
    return Money.of(rows[0].total);
  }

  async countFundsHeldSince(
    accountId: string,
    since: Date,
    tx?: Tx,
  ): Promise<number> {
    const manager = tx ?? this.dataSource.manager;
    const rows = await manager.query(
      `SELECT count(*)::int AS total
         FROM payment
        WHERE account_id = $1
          AND created_at >= $2
          AND state IN ('FUNDS_HELD', 'SENT_TO_BILLER', 'COMPLETED', 'UNKNOWN')`,
      [accountId, since],
    );
    return rows[0].total;
  }
}
