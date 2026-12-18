import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Money } from '../../../common/domain/money';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { DayBounds, PaymentStatsPort } from '../../fees-commissions';
import { PaymentState } from '../domain/payment-state';
import { PaymentEntity } from './payment.entity';

const HELD_OR_LATER_STATES: readonly PaymentState[] = [
  PaymentState.FUNDS_HELD,
  PaymentState.SENT_TO_BILLER,
  PaymentState.COMPLETED,
  PaymentState.UNKNOWN,
];

@Injectable()
export class TypeOrmPaymentStatsAdapter extends PaymentStatsPort {
  constructor(private readonly dataSource: DataSource) {
    super();
  }

  async sumCompletedToday(
    accountId: string,
    day: DayBounds,
    tx?: Tx,
  ): Promise<Money> {
    const manager = tx ?? this.dataSource.manager;
    const row = await manager
      .createQueryBuilder(PaymentEntity, 'p')
      .select('SUM(p.total_amount)::text', 'total')
      .where('p.account_id = :accountId', { accountId })
      .andWhere('p.state = :state', { state: PaymentState.COMPLETED })
      .andWhere('p.created_at >= :start', { start: day.start })
      .andWhere('p.created_at < :end', { end: day.end })
      .getRawOne<{ total: string | null }>();

    return row?.total ? Money.of(row.total) : Money.zero();
  }

  async countFundsHeldSince(
    accountId: string,
    since: Date,
    tx?: Tx,
  ): Promise<number> {
    const manager = tx ?? this.dataSource.manager;
    return manager
      .createQueryBuilder(PaymentEntity, 'p')
      .where('p.account_id = :accountId', { accountId })
      .andWhere('p.created_at >= :since', { since })
      .andWhere('p.state IN (:...states)', { states: HELD_OR_LATER_STATES })
      .getCount();
  }
}
