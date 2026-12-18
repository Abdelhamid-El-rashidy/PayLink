import { Injectable } from '@nestjs/common';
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
  constructor(private readonly repository: PaymentRepository) {}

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
}
