import { NotFoundError } from '../../../common/domain/errors';
import { Money } from '../../../common/domain/money';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { PaymentState } from '../domain/payment-state';
import { PaymentQueryService } from './payment-query.service';
import { PaymentRecord, PaymentRepository } from './ports/payment.repository';

class InMemoryPaymentRepository extends PaymentRepository {
  readonly rows = new Map<string, PaymentRecord>();

  async insert(record: PaymentRecord, _tx: Tx): Promise<void> {
    this.rows.set(record.id, { ...record });
  }

  async findById(id: string, _tx?: Tx): Promise<PaymentRecord | null> {
    return this.rows.get(id) ?? null;
  }

  async findByRef(ref: string, _tx?: Tx): Promise<PaymentRecord | null> {
    for (const row of this.rows.values()) {
      if (row.paymentRef === ref) {
        return row;
      }
    }
    return null;
  }

  async findByAccount(
    accountId: string,
    limit: number,
    offset: number,
    _tx?: Tx,
  ): Promise<{ items: PaymentRecord[]; total: number }> {
    const matching = Array.from(this.rows.values())
      .filter((row) => row.accountId === accountId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    return {
      items: matching.slice(offset, offset + limit),
      total: matching.length,
    };
  }

  async updateState(): Promise<void> {
    throw new Error('Not used in query tests');
  }

  async findDueUnknown(): Promise<PaymentRecord[]> {
    return [];
  }

  async scheduleRetry(): Promise<void> {
    throw new Error('Not used in query tests');
  }
}

describe('PaymentQueryService', () => {
  const t1 = new Date('2026-12-14T09:00:00.000Z');
  const t2 = new Date('2026-12-14T10:00:00.000Z');
  const t3 = new Date('2026-12-14T11:00:00.000Z');

  function makeRecord(overrides: Partial<PaymentRecord>): PaymentRecord {
    return {
      id: 'pay-default',
      paymentRef: 'PL-DEFAULT00001',
      idempotencyKey: 'idem-default',
      accountId: 'acc-A',
      billerId: 'biller-1',
      serviceId: 'svc-1',
      subscriberRef: 'sub-1',
      state: PaymentState.COMPLETED,
      billAmount: Money.of('350.00'),
      serviceFee: Money.of('2.50'),
      totalAmount: Money.of('352.50'),
      failureReason: null,
      retryCount: 0,
      nextRetryAt: null,
      createdAt: t1,
      updatedAt: t1,
      ...overrides,
    };
  }

  function setup() {
    const repo = new InMemoryPaymentRepository();
    const paymentA1 = makeRecord({
      id: 'pay-a1',
      paymentRef: 'PL-AAAAAAAA0001',
      accountId: 'acc-A',
      createdAt: t1,
      updatedAt: t1,
    });
    const paymentA2 = makeRecord({
      id: 'pay-a2',
      paymentRef: 'PL-AAAAAAAA0002',
      accountId: 'acc-A',
      createdAt: t3,
      updatedAt: t3,
    });
    const paymentB1 = makeRecord({
      id: 'pay-b1',
      paymentRef: 'PL-BBBBBBBB0001',
      accountId: 'acc-B',
      createdAt: t2,
      updatedAt: t2,
    });

    repo.rows.set(paymentA1.id, paymentA1);
    repo.rows.set(paymentA2.id, paymentA2);
    repo.rows.set(paymentB1.id, paymentB1);

    const service = new PaymentQueryService(repo);
    return { service, paymentA1, paymentA2, paymentB1 };
  }

  it('getForCustomer returns the record when owned by the account', async () => {
    const { service, paymentA1 } = setup();

    const result = await service.getForCustomer('acc-A', 'pay-a1');

    expect(result).toEqual(paymentA1);
  });

  it('getForCustomer rejects with PAYMENT_NOT_FOUND for another account payment', async () => {
    const { service } = setup();

    const foreignErr = await service
      .getForCustomer('acc-A', 'pay-b1')
      .catch((e: unknown) => e);
    const missingErr = await service
      .getForCustomer('acc-A', 'pay-missing')
      .catch((e: unknown) => e);

    expect(foreignErr).toBeInstanceOf(NotFoundError);
    expect((foreignErr as NotFoundError).code).toBe('PAYMENT_NOT_FOUND');
    expect((foreignErr as NotFoundError).message).toBe('payment not found');
    expect(foreignErr).toEqual(missingErr);
  });

  it('getForCustomer rejects with PAYMENT_NOT_FOUND for a non-existent id', async () => {
    const { service } = setup();

    const err = await service
      .getForCustomer('acc-A', 'non-existent')
      .catch((e: unknown) => e);

    expect(err).toBeInstanceOf(NotFoundError);
    expect((err as NotFoundError).code).toBe('PAYMENT_NOT_FOUND');
    expect((err as NotFoundError).message).toBe('payment not found');
  });

  it('listForCustomer returns only the account payments ordered by createdAt DESC', async () => {
    const { service, paymentA1, paymentA2 } = setup();

    const page = await service.listForCustomer('acc-A', 1, 10);

    expect(page).toEqual({
      items: [paymentA2, paymentA1],
      total: 2,
      page: 1,
      pageSize: 10,
    });
  });

  it('listForCustomer uses default pageSize 20 and clamps page < 1 and pageSize outside 1..100', async () => {
    const { service } = setup();

    const defaults = await service.listForCustomer('acc-A');
    expect(defaults.page).toBe(1);
    expect(defaults.pageSize).toBe(20);

    const clampedHigh = await service.listForCustomer('acc-A', 0, 250);
    expect(clampedHigh.page).toBe(1);
    expect(clampedHigh.pageSize).toBe(100);

    const clampedLow = await service.listForCustomer('acc-A', -3, 0);
    expect(clampedLow.page).toBe(1);
    expect(clampedLow.pageSize).toBe(1);
  });

  it('findByRefForSupport returns matching record and rejects unknown ref with PAYMENT_NOT_FOUND', async () => {
    const { service, paymentB1 } = setup();

    await expect(
      service.findByRefForSupport('PL-BBBBBBBB0001'),
    ).resolves.toEqual(paymentB1);

    const err = await service
      .findByRefForSupport('PL-UNKNOWN')
      .catch((e: unknown) => e);

    expect(err).toBeInstanceOf(NotFoundError);
    expect((err as NotFoundError).code).toBe('PAYMENT_NOT_FOUND');
    expect((err as NotFoundError).message).toBe('payment not found');
  });
});
