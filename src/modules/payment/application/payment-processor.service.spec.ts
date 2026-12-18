import { Logger } from '@nestjs/common';
import { NotFoundError } from '../../../common/domain/errors';
import { Money } from '../../../common/domain/money';
import { Tx, UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import { FakeClock } from '../../../common/testing/fake-clock';
import { PaymentState } from '../domain/payment-state';
import { BillerTimeoutError } from '../domain/payment.errors';
import { PaymentProcessor } from './payment-processor.service';
import { BillerGatewayPort } from './ports/biller-gateway.port';
import { PaymentRecord, PaymentRepository } from './ports/payment.repository';
import { WalletPort } from './ports/wallet.port';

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

  constructor(private readonly onUpdateState?: (to: PaymentState) => void) {
    super();
  }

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
    this.onUpdateState?.(to);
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
    _tx: Tx,
  ): Promise<void> {
    const existing = this.rows.get(id);
    if (existing) {
      this.rows.set(id, { ...existing, retryCount, nextRetryAt });
    }
  }
}

describe('PaymentProcessor', () => {
  const clock = new FakeClock(new Date('2026-12-14T10:00:00Z'));

  function makeSeededPayment(
    overrides: Partial<PaymentRecord> = {},
  ): PaymentRecord {
    const fixedNow = clock.now();
    return {
      id: 'pay-1',
      paymentRef: 'PL-A1B2C3D4E5F6',
      idempotencyKey: 'idem-1',
      accountId: 'acc-1',
      billerId: 'biller-1',
      serviceId: 'svc-1',
      subscriberRef: 'sub-123',
      state: PaymentState.FUNDS_HELD,
      billAmount: Money.of('350.00'),
      serviceFee: Money.of('2.50'),
      totalAmount: Money.of('352.50'),
      failureReason: null,
      retryCount: 0,
      nextRetryAt: null,
      createdAt: fixedNow,
      updatedAt: fixedNow,
      ...overrides,
    };
  }

  function setup(initialPayment: PaymentRecord | null = makeSeededPayment()) {
    let inTx = 0;
    const payInTxValues: number[] = [];
    const events: string[] = [];

    const repository = new InMemoryPaymentRepository((to) => {
      events.push(`update:${to}`);
    });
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

    const gatewayInquire = jest.fn();
    const gatewayPay = jest.fn().mockImplementation(async () => {
      payInTxValues.push(inTx);
      events.push('gateway.pay');
      return { outcome: 'CONFIRMED' as const };
    });
    const gatewayQueryPayment = jest.fn();
    const gateway: BillerGatewayPort = {
      inquire: gatewayInquire,
      pay: gatewayPay,
      queryPayment: gatewayQueryPayment,
    };

    const walletHold = jest.fn().mockResolvedValue(undefined);
    const walletCaptureHold = jest.fn().mockResolvedValue(undefined);
    const walletReleaseHold = jest.fn().mockResolvedValue(undefined);
    const wallet: WalletPort = {
      hold: walletHold,
      captureHold: walletCaptureHold,
      releaseHold: walletReleaseHold,
    };

    const processor = new PaymentProcessor(
      uow,
      gateway,
      wallet,
      repository,
      clock,
    );

    return {
      processor,
      repository,
      gatewayPay,
      walletCaptureHold,
      walletReleaseHold,
      payInTxValues,
      events,
    };
  }

  it('captures hold and completes payment when gateway confirms', async () => {
    const { processor, repository, walletCaptureHold, walletReleaseHold } =
      setup();

    await processor.process('pay-1');

    expect(repository.rows.get('pay-1')?.state).toBe(PaymentState.COMPLETED);
    expect(repository.updateStateCalls.map((c) => [c.from, c.to])).toEqual([
      [PaymentState.FUNDS_HELD, PaymentState.SENT_TO_BILLER],
      [PaymentState.SENT_TO_BILLER, PaymentState.COMPLETED],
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
  });

  it('calls gateway.pay outside any transaction after persisting SENT_TO_BILLER', async () => {
    const { processor, payInTxValues, events } = setup();

    await processor.process('pay-1');

    expect(payInTxValues).toEqual([0]);
    expect(events).toEqual([
      `update:${PaymentState.SENT_TO_BILLER}`,
      'gateway.pay',
      `update:${PaymentState.COMPLETED}`,
    ]);
  });

  it('releases hold and transitions SENT_TO_BILLER -> FAILED -> REFUNDED when gateway refuses', async () => {
    const {
      processor,
      repository,
      gatewayPay,
      walletCaptureHold,
      walletReleaseHold,
    } = setup();
    gatewayPay.mockResolvedValueOnce({
      outcome: 'REFUSED',
      reason: 'Insufficient quota',
    });

    await processor.process('pay-1');

    expect(repository.rows.get('pay-1')?.state).toBe(PaymentState.REFUNDED);
    expect(
      repository.updateStateCalls.map((c) => ({
        from: c.from,
        to: c.to,
        reason: c.reason,
      })),
    ).toEqual([
      {
        from: PaymentState.FUNDS_HELD,
        to: PaymentState.SENT_TO_BILLER,
        reason: null,
      },
      {
        from: PaymentState.SENT_TO_BILLER,
        to: PaymentState.FAILED,
        reason: 'Insufficient quota',
      },
      {
        from: PaymentState.FAILED,
        to: PaymentState.REFUNDED,
        reason: 'Insufficient quota',
      },
    ]);

    expect(walletReleaseHold).toHaveBeenCalledTimes(1);
    const [accountId, total, paymentId, tx] = walletReleaseHold.mock
      .calls[0] as [string, Money, string, Tx];
    expect(accountId).toBe('acc-1');
    expect(total.equals(Money.of('352.50'))).toBe(true);
    expect(paymentId).toBe('pay-1');
    expect(tx).toBe(fakeTx);
    expect(walletCaptureHold).not.toHaveBeenCalled();
  });

  it('moves payment to UNKNOWN without releasing or capturing on BillerTimeoutError', async () => {
    const {
      processor,
      repository,
      gatewayPay,
      walletCaptureHold,
      walletReleaseHold,
    } = setup();
    gatewayPay.mockRejectedValueOnce(new BillerTimeoutError('biller-1'));

    await expect(processor.process('pay-1')).resolves.toBeUndefined();

    expect(repository.rows.get('pay-1')?.state).toBe(PaymentState.UNKNOWN);
    expect(repository.rows.get('pay-1')?.failureReason).toBe('Biller timeout');
    expect(walletReleaseHold).not.toHaveBeenCalled();
    expect(walletCaptureHold).not.toHaveBeenCalled();
  });

  it('moves payment to UNKNOWN without releasing or throwing on generic gateway error', async () => {
    const loggerSpy = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    const {
      processor,
      repository,
      gatewayPay,
      walletCaptureHold,
      walletReleaseHold,
    } = setup();
    gatewayPay.mockRejectedValueOnce(new Error('socket hang up'));

    try {
      await expect(processor.process('pay-1')).resolves.toBeUndefined();
    } finally {
      loggerSpy.mockRestore();
    }

    expect(repository.rows.get('pay-1')?.state).toBe(PaymentState.UNKNOWN);
    expect(walletReleaseHold).not.toHaveBeenCalled();
    expect(walletCaptureHold).not.toHaveBeenCalled();
  });

  it('keeps state SENT_TO_BILLER without capture or release on ACCEPTED_PENDING', async () => {
    const {
      processor,
      repository,
      gatewayPay,
      walletCaptureHold,
      walletReleaseHold,
    } = setup();
    gatewayPay.mockResolvedValueOnce({ outcome: 'ACCEPTED_PENDING' });

    await processor.process('pay-1');

    expect(repository.rows.get('pay-1')?.state).toBe(
      PaymentState.SENT_TO_BILLER,
    );
    expect(walletCaptureHold).not.toHaveBeenCalled();
    expect(walletReleaseHold).not.toHaveBeenCalled();
  });

  it('returns idempotently without calling gateway.pay or wallet when payment is not FUNDS_HELD', async () => {
    const {
      processor,
      repository,
      gatewayPay,
      walletCaptureHold,
      walletReleaseHold,
    } = setup(makeSeededPayment({ state: PaymentState.COMPLETED }));

    await processor.process('pay-1');

    expect(gatewayPay).not.toHaveBeenCalled();
    expect(walletCaptureHold).not.toHaveBeenCalled();
    expect(walletReleaseHold).not.toHaveBeenCalled();
    expect(repository.updateStateCalls).toHaveLength(0);
  });

  it('throws NotFoundError (PAYMENT_NOT_FOUND) when payment does not exist', async () => {
    const { processor, gatewayPay, walletCaptureHold, walletReleaseHold } =
      setup(null);

    const err = await processor.process('missing-id').catch((e: unknown) => e);

    expect(err).toBeInstanceOf(NotFoundError);
    expect((err as NotFoundError).code).toBe('PAYMENT_NOT_FOUND');
    expect(gatewayPay).not.toHaveBeenCalled();
    expect(walletCaptureHold).not.toHaveBeenCalled();
    expect(walletReleaseHold).not.toHaveBeenCalled();
  });
});
