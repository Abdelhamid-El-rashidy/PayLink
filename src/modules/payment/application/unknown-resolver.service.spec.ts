import { Logger } from '@nestjs/common';
import { Money } from '../../../common/domain/money';
import { Tx, UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import { FakeClock } from '../../../common/testing/fake-clock';
import { PaymentState } from '../domain/payment-state';
import { BillerGatewayPort } from './ports/biller-gateway.port';
import { PaymentRecord, PaymentRepository } from './ports/payment.repository';
import { WalletPort } from './ports/wallet.port';
import { UnknownResolver } from './unknown-resolver.service';

const fakeTx = {} as unknown as Tx;

class InMemoryPaymentRepository extends PaymentRepository {
  readonly rows = new Map<string, PaymentRecord>();
  readonly updateStateCalls: Array<{
    id: string;
    from: PaymentState;
    to: PaymentState;
    reason: string | null;
    tx: Tx;
  }> = [];
  readonly scheduleRetryCalls: Array<{
    id: string;
    retryCount: number;
    nextRetryAt: Date | null;
    tx: Tx;
  }> = [];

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
    _accountId: string,
    _limit: number,
    _offset: number,
    _tx?: Tx,
  ): Promise<{ items: PaymentRecord[]; total: number }> {
    return { items: [], total: 0 };
  }

  async updateState(
    id: string,
    from: PaymentState,
    to: PaymentState,
    reason: string | null,
    tx: Tx,
  ): Promise<void> {
    this.updateStateCalls.push({ id, from, to, reason, tx });
    const existing = this.rows.get(id);
    if (!existing || existing.state !== from) {
      throw new Error(`Expected payment ${id} in state ${from}`);
    }
    this.rows.set(id, {
      ...existing,
      state: to,
      failureReason: reason,
    });
  }

  async findDueUnknown(
    _now: Date,
    _limit: number,
    _tx: Tx,
  ): Promise<PaymentRecord[]> {
    return [];
  }

  async scheduleRetry(
    id: string,
    retryCount: number,
    nextRetryAt: Date | null,
    tx: Tx,
  ): Promise<void> {
    this.scheduleRetryCalls.push({ id, retryCount, nextRetryAt, tx });
    const existing = this.rows.get(id);
    if (existing) {
      this.rows.set(id, { ...existing, retryCount, nextRetryAt });
    }
  }
}

describe('UnknownResolver', () => {
  const fixedNow = new Date('2026-12-14T10:00:00.000Z');

  function makeUnknownPayment(
    overrides: Partial<PaymentRecord> = {},
  ): PaymentRecord {
    return {
      id: 'pay-1',
      paymentRef: 'PL-A1B2C3D4E5F6',
      idempotencyKey: 'idem-1',
      accountId: 'acc-1',
      billerId: 'biller-1',
      serviceId: 'svc-1',
      subscriberRef: 'sub-123',
      state: PaymentState.UNKNOWN,
      billAmount: Money.of('350.00'),
      serviceFee: Money.of('2.50'),
      totalAmount: Money.of('352.50'),
      failureReason: 'Biller timeout',
      retryCount: 0,
      nextRetryAt: fixedNow,
      createdAt: fixedNow,
      updatedAt: fixedNow,
      ...overrides,
    };
  }

  function setup(initialPayment: PaymentRecord | null = makeUnknownPayment()) {
    const clock = new FakeClock(fixedNow);
    let inTx = 0;
    const queryInTxValues: number[] = [];

    const repository = new InMemoryPaymentRepository();
    if (initialPayment) {
      repository.rows.set(initialPayment.id, initialPayment);
    }

    const uow = {
      run: jest.fn(async <T>(work: (tx: Tx) => Promise<T>): Promise<T> => {
        inTx += 1;
        try {
          return await work(fakeTx);
        } finally {
          inTx -= 1;
        }
      }),
    } as unknown as UnitOfWork;

    const gatewayQueryPayment = jest.fn().mockImplementation(async () => {
      queryInTxValues.push(inTx);
      return { outcome: 'CONFIRMED' as const };
    });
    const gateway: BillerGatewayPort = {
      inquire: jest.fn(),
      pay: jest.fn(),
      queryPayment: gatewayQueryPayment,
    };

    const walletCaptureHold = jest.fn().mockResolvedValue(undefined);
    const walletReleaseHold = jest.fn().mockResolvedValue(undefined);
    const wallet: WalletPort = {
      hold: jest.fn().mockResolvedValue(undefined),
      captureHold: walletCaptureHold,
      releaseHold: walletReleaseHold,
    };

    const resolver = new UnknownResolver(
      uow,
      gateway,
      wallet,
      repository,
      clock,
    );

    return {
      resolver,
      repository,
      gatewayQueryPayment,
      walletCaptureHold,
      walletReleaseHold,
      queryInTxValues,
    };
  }

  it('captures hold, completes payment, and clears retry schedule when CONFIRMED', async () => {
    const { resolver, repository, walletCaptureHold, walletReleaseHold } =
      setup();

    await resolver.resolveOne('pay-1');

    expect(repository.rows.get('pay-1')?.state).toBe(PaymentState.COMPLETED);
    expect(repository.updateStateCalls.map((c) => [c.from, c.to])).toEqual([
      [PaymentState.UNKNOWN, PaymentState.COMPLETED],
    ]);
    expect(walletCaptureHold).toHaveBeenCalledTimes(1);
    const [total, paymentId, opts, tx] = walletCaptureHold.mock.calls[0] as [
      Money,
      string,
      { serviceFee: Money },
      Tx,
    ];
    expect(total.equals(Money.of('352.50'))).toBe(true);
    expect(paymentId).toBe('pay-1');
    expect(opts.serviceFee.equals(Money.of('2.50'))).toBe(true);
    expect(tx).toBe(fakeTx);
    expect(walletReleaseHold).not.toHaveBeenCalled();
    expect(repository.scheduleRetryCalls).toEqual([
      { id: 'pay-1', retryCount: 0, nextRetryAt: null, tx: fakeTx },
    ]);
  });

  it('releases hold and transitions UNKNOWN -> FAILED -> REFUNDED when REFUSED', async () => {
    const {
      resolver,
      repository,
      gatewayQueryPayment,
      walletCaptureHold,
      walletReleaseHold,
    } = setup();
    gatewayQueryPayment.mockResolvedValueOnce({
      outcome: 'REFUSED',
      reason: 'Subscriber blocked',
    });

    await resolver.resolveOne('pay-1');

    expect(repository.rows.get('pay-1')?.state).toBe(PaymentState.REFUNDED);
    expect(repository.rows.get('pay-1')?.failureReason).toBe(
      'Subscriber blocked',
    );
    expect(
      repository.updateStateCalls.map((c) => ({
        from: c.from,
        to: c.to,
        reason: c.reason,
      })),
    ).toEqual([
      {
        from: PaymentState.UNKNOWN,
        to: PaymentState.FAILED,
        reason: 'Subscriber blocked',
      },
      {
        from: PaymentState.FAILED,
        to: PaymentState.REFUNDED,
        reason: 'Subscriber blocked',
      },
    ]);
    expect(walletReleaseHold).toHaveBeenCalledTimes(1);
    expect(walletCaptureHold).not.toHaveBeenCalled();
  });

  it('schedules next retry at now + 5 min when PENDING with retryCount 0', async () => {
    const {
      resolver,
      repository,
      gatewayQueryPayment,
      walletCaptureHold,
      walletReleaseHold,
    } = setup(makeUnknownPayment({ retryCount: 0 }));
    gatewayQueryPayment.mockResolvedValueOnce({ outcome: 'PENDING' });

    await resolver.resolveOne('pay-1');

    expect(repository.rows.get('pay-1')?.state).toBe(PaymentState.UNKNOWN);
    expect(repository.scheduleRetryCalls).toEqual([
      {
        id: 'pay-1',
        retryCount: 1,
        nextRetryAt: new Date('2026-12-14T10:05:00.000Z'),
        tx: fakeTx,
      },
    ]);
    expect(walletCaptureHold).not.toHaveBeenCalled();
    expect(walletReleaseHold).not.toHaveBeenCalled();
  });

  it('treats NOT_FOUND like PENDING and never refunds', async () => {
    const {
      resolver,
      repository,
      gatewayQueryPayment,
      walletCaptureHold,
      walletReleaseHold,
    } = setup(makeUnknownPayment({ retryCount: 0 }));
    gatewayQueryPayment.mockResolvedValueOnce({ outcome: 'NOT_FOUND' });

    await resolver.resolveOne('pay-1');

    expect(repository.rows.get('pay-1')?.state).toBe(PaymentState.UNKNOWN);
    expect(repository.scheduleRetryCalls).toEqual([
      {
        id: 'pay-1',
        retryCount: 1,
        nextRetryAt: new Date('2026-12-14T10:05:00.000Z'),
        tx: fakeTx,
      },
    ]);
    expect(walletCaptureHold).not.toHaveBeenCalled();
    expect(walletReleaseHold).not.toHaveBeenCalled();
  });

  it('sets nextRetryAt to null when PENDING at retryCount 2', async () => {
    const {
      resolver,
      repository,
      gatewayQueryPayment,
      walletCaptureHold,
      walletReleaseHold,
    } = setup(makeUnknownPayment({ retryCount: 2 }));
    gatewayQueryPayment.mockResolvedValueOnce({ outcome: 'PENDING' });

    await resolver.resolveOne('pay-1');

    expect(repository.rows.get('pay-1')?.state).toBe(PaymentState.UNKNOWN);
    expect(repository.scheduleRetryCalls).toEqual([
      {
        id: 'pay-1',
        retryCount: 3,
        nextRetryAt: null,
        tx: fakeTx,
      },
    ]);
    expect(walletCaptureHold).not.toHaveBeenCalled();
    expect(walletReleaseHold).not.toHaveBeenCalled();
  });

  it('treats generic queryPayment error as PENDING without throwing or releasing', async () => {
    const loggerSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const {
      resolver,
      repository,
      gatewayQueryPayment,
      walletCaptureHold,
      walletReleaseHold,
    } = setup(makeUnknownPayment({ retryCount: 0 }));
    gatewayQueryPayment.mockRejectedValueOnce(new Error('network timeout'));

    try {
      await expect(resolver.resolveOne('pay-1')).resolves.toBeUndefined();
    } finally {
      loggerSpy.mockRestore();
    }

    expect(repository.rows.get('pay-1')?.state).toBe(PaymentState.UNKNOWN);
    expect(repository.scheduleRetryCalls).toEqual([
      {
        id: 'pay-1',
        retryCount: 1,
        nextRetryAt: new Date('2026-12-14T10:05:00.000Z'),
        tx: fakeTx,
      },
    ]);
    expect(walletCaptureHold).not.toHaveBeenCalled();
    expect(walletReleaseHold).not.toHaveBeenCalled();
  });

  it('calls gateway.queryPayment outside any transaction (inTx === 0)', async () => {
    const { resolver, queryInTxValues } = setup();

    await resolver.resolveOne('pay-1');

    expect(queryInTxValues).toEqual([0]);
  });

  it('returns without calling queryPayment or wallet when payment is not UNKNOWN', async () => {
    const {
      resolver,
      gatewayQueryPayment,
      walletCaptureHold,
      walletReleaseHold,
    } = setup(makeUnknownPayment({ state: PaymentState.COMPLETED }));

    await resolver.resolveOne('pay-1');

    expect(gatewayQueryPayment).not.toHaveBeenCalled();
    expect(walletCaptureHold).not.toHaveBeenCalled();
    expect(walletReleaseHold).not.toHaveBeenCalled();
  });

  it('does nothing in tx B if payment state changed away from UNKNOWN during queryPayment', async () => {
    const {
      resolver,
      repository,
      gatewayQueryPayment,
      walletCaptureHold,
      walletReleaseHold,
    } = setup();

    gatewayQueryPayment.mockImplementationOnce(async () => {
      const row = repository.rows.get('pay-1');
      if (row) {
        repository.rows.set('pay-1', {
          ...row,
          state: PaymentState.COMPLETED,
          failureReason: null,
        });
      }
      return { outcome: 'CONFIRMED' as const };
    });

    await resolver.resolveOne('pay-1');

    expect(walletCaptureHold).not.toHaveBeenCalled();
    expect(walletReleaseHold).not.toHaveBeenCalled();
    expect(repository.updateStateCalls).toHaveLength(0);
    expect(repository.scheduleRetryCalls).toHaveLength(0);
  });
});
