import { Injectable, Optional } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { NotFoundError } from '../../../common/domain/errors';
import { PaymentRecord, PaymentRepository } from './ports/payment.repository';

export interface PaymentListPage {
  items: PaymentRecord[];
  total: number;
  page: number;
  pageSize: number;
}

@Injectable()
export class PaymentQueryService {
  constructor(
    private readonly repository: PaymentRepository,
    @Optional() private readonly dataSource?: DataSource,
  ) {}

  async getForCustomer(
    accountId: string,
    paymentId: string,
  ): Promise<PaymentRecord> {
    const record = await this.repository.findById(paymentId);
    if (!record || record.accountId !== accountId) {
      throw new NotFoundError('payment not found', 'PAYMENT_NOT_FOUND');
    }
    return record;
  }

  async listForCustomer(
    accountId: string,
    page = 1,
    pageSize = 20,
  ): Promise<PaymentListPage> {
    const safePage = Math.max(1, Math.trunc(page));
    const safePageSize = Math.min(100, Math.max(1, Math.trunc(pageSize)));
    const offset = (safePage - 1) * safePageSize;
    const { items, total } = await this.repository.findByAccount(
      accountId,
      safePageSize,
      offset,
    );
    return { items, total, page: safePage, pageSize: safePageSize };
  }

  async findByRefForSupport(ref: string): Promise<PaymentRecord> {
    const record = await this.repository.findByRef(ref);
    if (!record) {
      throw new NotFoundError('payment not found', 'PAYMENT_NOT_FOUND');
    }
    return record;
  }

  async getSupportPaymentHistory(ref: string) {
    const record = await this.findByRefForSupport(ref);
    if (!this.dataSource)
      return { record, stateHistory: [], ledgerEntries: [] };
    const [stateHistory, ledgerEntries] = await Promise.all([
      this.dataSource.query(
        `SELECT from_state AS "fromState", to_state AS "toState", reason, created_at AS "createdAt" FROM payment_state_history WHERE payment_id = $1 ORDER BY created_at, history_id`,
        [record.id],
      ),
      this.dataSource.query(
        `SELECT entry_type AS type, amount::text AS amount, reference_id AS "referenceId", created_at AS "createdAt" FROM ledger_entry WHERE reference_id = $1 ORDER BY created_at, entry_id`,
        [record.id],
      ),
    ]);
    return { record, stateHistory, ledgerEntries };
  }
}
