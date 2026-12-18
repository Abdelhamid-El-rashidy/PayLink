import {
  DailyLimitExceededError,
  InsufficientFundsError,
  NotFoundError,
} from '../../../common/domain/errors';
import { Money } from '../../../common/domain/money';
import { Tx, UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import { FakeClock } from '../../../common/testing/fake-clock';
import {
  FeePolicy,
  FeeQuote,
  PaymentValidationService,
} from '../../fees-commissions';
import { IdempotencyInProgressError } from '../domain/idempotency.errors';
import { PaymentState } from '../domain/payment-state';
import { BillNotFoundError } from '../domain/payment.errors';
import { IdempotencyService } from './idempotency.service';
import { PayBillCommand, PayBillService } from './pay-bill.service';
import { BillerCatalogPort } from './ports/biller-catalog.port';
import { BillerGatewayPort } from './ports/biller-gateway.port';
import { PaymentRecord, PaymentRepository } from './ports/payment.repository';
import { WalletPort } from './ports/wallet.port';

const fakeTx = {} as unknown as Tx;
const FIXED_NOW = new Date('2026-12-14T10:00:00Z');

class InMemoryPaymentRepository extends PaymentRepository {
  readonly rows = new Map<string, PaymentRecord>();
  readonly updateStateCalls: Array<{
    id: string;
    from: PaymentState;
    to: PaymentState;
    reason: string | null;
    tx: Tx;
  }> = [];

  constructor(private readonly onInsert?: () => void) {
    super();
  }

  async insert(record: PaymentRecord, _tx: Tx): Promise<void> {
    this.onInsert?.();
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
    _tx: Tx,
  ): Promise<void> {
    const existing = this.rows.get(id);
    if (existing) {
      this.rows.set(id, { ...existing, retryCount, nextRetryAt });
    }
  }
}

describe('PayBillService', () => {
  const defaultCommand: PayBillCommand = {
    accountId: 'acc-1',
    serviceId: 'svc-1',
    subscriberRef: 'sub-123',
    idempotencyKey: 'idem-1',
  };

  function setup(callOrder: string[] = []) {
    const clock = new FakeClock(FIXED_NOW);
    const repository = new InMemoryPaymentRepository(() => {
      callOrder.push('insert');
    });

    const uow = {
      run: jest.fn(async <T>(work: (tx: Tx) => Promise<T>): Promise<T> => {
        return work(fakeTx);
      }),
    } as unknown as UnitOfWork;

    const idempotencyBegin = jest.fn().mockResolvedValue({
      outcome: 'PROCEED',
      recordId: 'rec-1',
    });
    const idempotencyComplete = jest.fn().mockResolvedValue(undefined);
    const idempotency = {
      begin: idempotencyBegin,
      complete: idempotencyComplete,
    } as unknown as IdempotencyService;

    const catalogGetService = jest.fn().mockResolvedValue({
      billerId: 'biller-1',
      serviceType: 'ELECTRICITY',
      active: true,
    });
    const catalog: BillerCatalogPort = {
      getService: catalogGetService,
    };

    const gatewayInquire = jest.fn().mockImplementation(async () => {
      callOrder.push('inquire');
      return {
        billerReference: 'biller-ref-1',
        amountDue: Money.of('350.00'),
      };
    });
    const gatewayPay = jest.fn();
    const gatewayQueryPayment = jest.fn();
    const gateway: BillerGatewayPort = {
      inquire: gatewayInquire,
      pay: gatewayPay,
      queryPayment: gatewayQueryPayment,
    };

    const defaultQuote: FeeQuote = {
      billAmount: Money.of('350.00'),
      fee: Money.of('2.50'),
      total: Money.of('352.50'),
      promotionApplied: false,
    };
    const feePolicyQuote = jest.fn().mockImplementation(async () => {
      callOrder.push('quote');
      return defaultQuote;
    });
    const feePolicy: FeePolicy = {
      quote: feePolicyQuote,
    };

    const assertPayable = jest.fn().mockImplementation(async () => {
      callOrder.push('assertPayable');
    });
    const validation = {
      assertPayable,
    } as unknown as PaymentValidationService;

    const walletHold = jest.fn().mockImplementation(async () => {
      callOrder.push('hold');
    });
    const walletCaptureHold = jest.fn().mockResolvedValue(undefined);
    const walletReleaseHold = jest.fn().mockResolvedValue(undefined);
    const wallet: WalletPort = {
      hold: walletHold,
      captureHold: walletCaptureHold,
      releaseHold: walletReleaseHold,
    };

    const service = new PayBillService(
      uow,
      idempotency,
      catalog,
      gateway,
      feePolicy,
      validation,
      wallet,
      repository,
      clock,
    );

    return {
      service,
      repository,
      clock,
      idempotencyBegin,
      idempotencyComplete,
      catalogGetService,
      gatewayInquire,
      gatewayPay,
      feePolicyQuote,
      assertPayable,
      walletHold,
    };
  }

  it('holds funds, records FUNDS_HELD, and completes idempotency on the happy path', async () => {
    const { service, walletHold, idempotencyComplete } = setup();

    const result = await service.pay(defaultCommand);

    expect(result.state).toBe(PaymentState.FUNDS_HELD);
    expect(result.billAmount).toBe('350.00');
    expect(result.serviceFee).toBe('2.50');
    expect(result.totalAmount).toBe('352.50');
    expect(result.failureReason).toBeNull();
    expect(result.paymentRef).toMatch(/^PL-[A-Z0-9]{12}$/);

    expect(walletHold).toHaveBeenCalledTimes(1);
    const [accountId, total, paymentId, tx] = walletHold.mock.calls[0] as [
      string,
      Money,
      string,
      Tx,
    ];
    expect(accountId).toBe('acc-1');
    expect(total.equals(Money.of('352.50'))).toBe(true);
    expect(paymentId).toBe(result.paymentId);
    expect(tx).toBe(fakeTx);

    expect(idempotencyComplete).toHaveBeenCalledTimes(1);
    expect(idempotencyComplete).toHaveBeenCalledWith(
      'rec-1',
      result.paymentId,
      result,
      fakeTx,
    );
  });

  it('executes inquire -> quote -> insert -> assertPayable -> hold in order', async () => {
    const callOrder: string[] = [];
    const { service } = setup(callOrder);

    await service.pay(defaultCommand);

    expect(callOrder).toEqual([
      'inquire',
      'quote',
      'insert',
      'assertPayable',
      'hold',
    ]);
  });

  it('never calls biller gateway pay() in any scenario', async () => {
    const happy = setup();
    await happy.service.pay(defaultCommand);
    expect(happy.gatewayPay).not.toHaveBeenCalled();

    const rejected = setup();
    rejected.assertPayable.mockRejectedValueOnce(
      new DailyLimitExceededError('5000.00', '4800.00', '352.50'),
    );
    await rejected.service.pay(defaultCommand);
    expect(rejected.gatewayPay).not.toHaveBeenCalled();

    const insufficient = setup();
    insufficient.walletHold.mockRejectedValueOnce(
      new InsufficientFundsError('100.00', '352.50'),
    );
    await insufficient.service.pay(defaultCommand);
    expect(insufficient.gatewayPay).not.toHaveBeenCalled();
  });

  it('returns mapped existing payment on idempotency REPLAY without calling inquire, quote, or hold', async () => {
    const {
      service,
      repository,
      idempotencyBegin,
      gatewayInquire,
      feePolicyQuote,
      walletHold,
    } = setup();

    const existing: PaymentRecord = {
      id: 'pay-existing',
      paymentRef: 'PL-ABCDEF123456',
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
      createdAt: FIXED_NOW,
      updatedAt: FIXED_NOW,
    };
    repository.rows.set(existing.id, existing);

    idempotencyBegin.mockResolvedValueOnce({
      outcome: 'REPLAY',
      paymentId: 'pay-existing',
      responseSnapshot: null,
    });

    const result = await service.pay(defaultCommand);

    expect(result).toEqual({
      paymentId: 'pay-existing',
      paymentRef: 'PL-ABCDEF123456',
      state: PaymentState.FUNDS_HELD,
      billAmount: '350.00',
      serviceFee: '2.50',
      totalAmount: '352.50',
      failureReason: null,
    });
    expect(gatewayInquire).not.toHaveBeenCalled();
    expect(feePolicyQuote).not.toHaveBeenCalled();
    expect(walletHold).not.toHaveBeenCalled();
  });

  it('rejects with SERVICE_NOT_AVAILABLE when the service is missing or inactive without inserting', async () => {
    const missing = setup();
    missing.catalogGetService.mockResolvedValueOnce(null);

    await expect(missing.service.pay(defaultCommand)).rejects.toMatchObject({
      code: 'SERVICE_NOT_AVAILABLE',
    });
    expect(missing.repository.rows.size).toBe(0);

    const inactive = setup();
    inactive.catalogGetService.mockResolvedValueOnce({
      billerId: 'biller-1',
      serviceType: 'ELECTRICITY',
      active: false,
    });

    const err = await inactive.service
      .pay(defaultCommand)
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(NotFoundError);
    expect((err as NotFoundError).code).toBe('SERVICE_NOT_AVAILABLE');
    expect(inactive.repository.rows.size).toBe(0);
  });

  it('propagates BillNotFoundError from inquire without inserting or holding funds', async () => {
    const { service, repository, gatewayInquire, walletHold } = setup();
    gatewayInquire.mockRejectedValueOnce(
      new BillNotFoundError('biller-1', 'sub-123'),
    );

    await expect(service.pay(defaultCommand)).rejects.toBeInstanceOf(
      BillNotFoundError,
    );
    expect(repository.rows.size).toBe(0);
    expect(walletHold).not.toHaveBeenCalled();
  });

  it('marks payment REJECTED and completes idempotency when assertPayable throws a DomainError', async () => {
    const {
      service,
      repository,
      assertPayable,
      walletHold,
      idempotencyComplete,
    } = setup();
    const limitError = new DailyLimitExceededError(
      '5000.00',
      '4800.00',
      '352.50',
    );
    assertPayable.mockRejectedValueOnce(limitError);

    const result = await service.pay(defaultCommand);

    expect(result.state).toBe(PaymentState.REJECTED);
    expect(result.failureReason).toBe(limitError.message);
    expect(walletHold).not.toHaveBeenCalled();
    expect(repository.rows.get(result.paymentId)?.state).toBe(
      PaymentState.REJECTED,
    );
    expect(idempotencyComplete).toHaveBeenCalledWith(
      'rec-1',
      result.paymentId,
      result,
      fakeTx,
    );
  });

  it('marks payment REJECTED and completes idempotency when wallet.hold throws InsufficientFundsError', async () => {
    const { service, repository, walletHold, idempotencyComplete } = setup();
    const fundsError = new InsufficientFundsError('100.00', '352.50');
    walletHold.mockRejectedValueOnce(fundsError);

    const result = await service.pay(defaultCommand);

    expect(result.state).toBe(PaymentState.REJECTED);
    expect(result.failureReason).toBe(fundsError.message);
    expect(repository.rows.get(result.paymentId)?.state).toBe(
      PaymentState.REJECTED,
    );
    expect(idempotencyComplete).toHaveBeenCalledWith(
      'rec-1',
      result.paymentId,
      result,
      fakeTx,
    );
  });

  it('propagates non-domain errors from wallet.hold without calling idempotency.complete', async () => {
    const { service, walletHold, idempotencyComplete } = setup();
    const dbError = new Error('database connection lost');
    walletHold.mockRejectedValueOnce(dbError);

    await expect(service.pay(defaultCommand)).rejects.toBe(dbError);
    expect(idempotencyComplete).not.toHaveBeenCalled();
  });

  it('propagates IdempotencyInProgressError from begin and calls nothing else', async () => {
    const {
      service,
      repository,
      idempotencyBegin,
      idempotencyComplete,
      catalogGetService,
      gatewayInquire,
      feePolicyQuote,
      assertPayable,
      walletHold,
    } = setup();
    idempotencyBegin.mockRejectedValueOnce(new IdempotencyInProgressError());

    await expect(service.pay(defaultCommand)).rejects.toBeInstanceOf(
      IdempotencyInProgressError,
    );
    expect(catalogGetService).not.toHaveBeenCalled();
    expect(gatewayInquire).not.toHaveBeenCalled();
    expect(feePolicyQuote).not.toHaveBeenCalled();
    expect(assertPayable).not.toHaveBeenCalled();
    expect(walletHold).not.toHaveBeenCalled();
    expect(idempotencyComplete).not.toHaveBeenCalled();
    expect(repository.rows.size).toBe(0);
  });
});
