import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { Clock } from '../src/common/domain/clock';
import { InsufficientFundsError } from '../src/common/domain/errors';
import { Money } from '../src/common/domain/money';
import { Tx } from '../src/common/infrastructure/unit-of-work';
import { FakeClock } from '../src/common/testing/fake-clock';
import {
  FeePolicy,
  FeeQuoteInput,
  PaymentValidationService,
} from '../src/modules/fees-commissions';
import {
  BillerCatalogPort,
  BillerGatewayPort,
  BillerPayResult,
  PayBillService,
  WalletPort,
} from '../src/modules/payment';
import { PaymentProcessor } from '../src/modules/payment/application/payment-processor.service';
import { IdempotencyInProgressError } from '../src/modules/payment/domain/idempotency.errors';
import { PaymentState } from '../src/modules/payment/domain/payment-state';
import { BillerTimeoutError } from '../src/modules/payment/domain/payment.errors';
import { PaymentEntity } from '../src/modules/payment/infrastructure/payment.entity';
import { PaymentModule } from '../src/modules/payment/payment.module';

const BASE_NOW = new Date('2026-12-14T10:00:00.000Z');
const SEED_ACCOUNT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SEED_BILLER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SEED_SERVICE_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

interface WalletBalance {
  available: Money;
  held: Money;
}

class InMemoryWalletFake extends WalletPort {
  private readonly balances = new Map<string, WalletBalance>();
  private readonly heldByPayment = new Map<
    string,
    { accountId: string; total: Money }
  >();
  private readonly locks = new Map<string, Promise<void>>();

  readonly hold = jest.fn(
    async (
      accountId: string,
      total: Money,
      paymentId: string,
      _tx: Tx,
    ): Promise<void> => {
      await this.withAccountLock(accountId, async () => {
        const current = this.balances.get(accountId) ?? {
          available: Money.zero(),
          held: Money.zero(),
        };
        if (current.available.lt(total)) {
          throw new InsufficientFundsError(
            current.available.toString(),
            total.toString(),
          );
        }
        this.balances.set(accountId, {
          available: current.available.subtract(total),
          held: current.held.add(total),
        });
        this.heldByPayment.set(paymentId, { accountId, total });
      });
    },
  );

  readonly captureHold = jest.fn(
    async (
      total: Money,
      paymentId: string,
      _opts: {
        serviceFee: Money;
        agentCommission?: Money;
        agentAccountId?: string;
      },
      _tx: Tx,
    ): Promise<void> => {
      const entry = this.heldByPayment.get(paymentId);
      if (!entry) {
        return;
      }
      await this.withAccountLock(entry.accountId, async () => {
        const current = this.balances.get(entry.accountId) ?? {
          available: Money.zero(),
          held: Money.zero(),
        };
        this.balances.set(entry.accountId, {
          available: current.available,
          held: current.held.subtract(total),
        });
      });
    },
  );

  readonly releaseHold = jest.fn(
    async (
      accountId: string,
      total: Money,
      _paymentId: string,
      _tx: Tx,
    ): Promise<void> => {
      await this.withAccountLock(accountId, async () => {
        const current = this.balances.get(accountId) ?? {
          available: Money.zero(),
          held: Money.zero(),
        };
        this.balances.set(accountId, {
          available: current.available.add(total),
          held: current.held.subtract(total),
        });
      });
    },
  );

  reset(accountId: string, available: Money): void {
    this.balances.clear();
    this.heldByPayment.clear();
    this.locks.clear();
    this.balances.set(accountId, { available, held: Money.zero() });
    this.hold.mockClear();
    this.captureHold.mockClear();
    this.releaseHold.mockClear();
  }

  getBalance(accountId: string): WalletBalance {
    return (
      this.balances.get(accountId) ?? {
        available: Money.zero(),
        held: Money.zero(),
      }
    );
  }

  private async withAccountLock<T>(
    accountId: string,
    work: () => Promise<T>,
  ): Promise<T> {
    const previous = this.locks.get(accountId) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>((resolve) => {
      release = resolve;
    });
    this.locks.set(
      accountId,
      previous.then(() => current),
    );
    await previous;
    try {
      return await work();
    } finally {
      release();
    }
  }
}

class FakeBillerGateway extends BillerGatewayPort {
  private nextPayHandler: (billerId: string) => Promise<BillerPayResult> =
    async () => ({ outcome: 'CONFIRMED' });

  setPayBehavior(
    handler: (billerId: string) => Promise<BillerPayResult>,
  ): void {
    this.nextPayHandler = handler;
  }

  async inquire(_billerId: string, subscriberRef: string) {
    return {
      billerReference: `BREF-${subscriberRef}`,
      amountDue: Money.of('350.00'),
    };
  }

  async pay(
    billerId: string,
    _paymentRef: string,
    _subscriberRef: string,
    _amount: Money,
  ): Promise<BillerPayResult> {
    return this.nextPayHandler(billerId);
  }

  async queryPayment(_billerId: string, _paymentRef: string) {
    return { outcome: 'PENDING' as const };
  }
}

describe('Payment Hard Cases (e2e, real Postgres)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let payBill: PayBillService;
  let processor: PaymentProcessor;
  const fakeClock = new FakeClock(BASE_NOW);
  const fakeWallet = new InMemoryWalletFake();
  const fakeGateway = new FakeBillerGateway();

  async function seedPrerequisites(): Promise<void> {
    await dataSource.query(
      `INSERT INTO "account" ("account_id", "account_type", "full_name", "phone")
       VALUES ($1, $2, $3, $4)
       ON CONFLICT DO NOTHING`,
      [SEED_ACCOUNT_ID, 'CUSTOMER', 'Hard Case Test User', '+201000000088'],
    );
    await dataSource.query(
      `INSERT INTO "biller" ("biller_id", "name", "protocol")
       VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING`,
      [SEED_BILLER_ID, 'Hard Case Biller', 'REST_JSON'],
    );
    await dataSource.query(
      `INSERT INTO "biller_service" ("service_id", "biller_id", "service_type", "name", "min_amount", "max_amount")
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT DO NOTHING`,
      [
        SEED_SERVICE_ID,
        SEED_BILLER_ID,
        'ELECTRICITY',
        'Hard Case Service',
        '5.00',
        '10000.00',
      ],
    );
  }

  beforeAll(async () => {
    const fakeCatalog: BillerCatalogPort = {
      getService: async (serviceId: string) =>
        serviceId === SEED_SERVICE_ID
          ? {
              billerId: SEED_BILLER_ID,
              serviceType: 'ELECTRICITY',
              active: true,
            }
          : null,
    };

    const fixedFeePolicy: FeePolicy = {
      quote: async (input: FeeQuoteInput) => {
        const fee = Money.of('2.50');
        return {
          billAmount: input.billAmount,
          fee,
          total: input.billAmount.add(fee),
          promotionApplied: false,
        };
      },
    };

    const noopValidation = {
      assertPayable: async () => undefined,
    } as unknown as PaymentValidationService;

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, PaymentModule],
    })
      .overrideProvider(Clock)
      .useValue(fakeClock)
      .overrideProvider(WalletPort)
      .useValue(fakeWallet)
      .overrideProvider(BillerGatewayPort)
      .useValue(fakeGateway)
      .overrideProvider(BillerCatalogPort)
      .useValue(fakeCatalog)
      .overrideProvider(FeePolicy)
      .useValue(fixedFeePolicy)
      .overrideProvider(PaymentValidationService)
      .useValue(noopValidation)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    dataSource = app.get(DataSource);
    await dataSource.runMigrations();
    await seedPrerequisites();

    payBill = app.get(PayBillService);
    processor = app.get(PaymentProcessor);
  });

  beforeEach(async () => {
    fakeClock.set(BASE_NOW);
    fakeWallet.reset(SEED_ACCOUNT_ID, Money.of('400.00'));
    fakeGateway.setPayBehavior(async () => ({ outcome: 'CONFIRMED' }));
    await dataSource.query(
      'TRUNCATE TABLE "idempotency_record", "payment" CASCADE',
    );
  });

  afterAll(async () => {
    await app?.close();
  });

  it('HC1: sequential pay() calls with same idempotencyKey return same paymentId and hold once', async () => {
    const cmd = {
      accountId: SEED_ACCOUNT_ID,
      serviceId: SEED_SERVICE_ID,
      subscriberRef: 'SUB-HC1-SEQ',
      idempotencyKey: 'hc1-seq-key',
    };

    const first = await payBill.pay(cmd);
    const second = await payBill.pay(cmd);

    expect(second.paymentId).toBe(first.paymentId);
    expect(await dataSource.getRepository(PaymentEntity).count()).toBe(1);
    expect(fakeWallet.hold).toHaveBeenCalledTimes(1);
  });

  it('HC2: timeout leaves payment UNKNOWN with retry_count 0, next_retry_at set, and funds still held', async () => {
    fakeGateway.setPayBehavior(async (billerId) => {
      throw new BillerTimeoutError(billerId);
    });

    const initial = await payBill.pay({
      accountId: SEED_ACCOUNT_ID,
      serviceId: SEED_SERVICE_ID,
      subscriberRef: 'SUB-HC2',
      idempotencyKey: 'hc2-key',
    });
    expect(initial.state).toBe(PaymentState.FUNDS_HELD);

    await processor.process(initial.paymentId);

    const saved = await dataSource
      .getRepository(PaymentEntity)
      .findOneByOrFail({ id: initial.paymentId });
    expect(saved.state).toBe(PaymentState.UNKNOWN);
    expect(saved.retryCount).toBe(0);
    expect(saved.nextRetryAt).not.toBeNull();
    expect(fakeWallet.releaseHold).not.toHaveBeenCalled();
    expect(
      fakeWallet.getBalance(SEED_ACCOUNT_ID).held.equals(Money.of('352.50')),
    ).toBe(true);
  });

  it('HC3: refused biller call refunds payment, stores failure reason, and restores available balance', async () => {
    fakeGateway.setPayBehavior(async () => ({
      outcome: 'REFUSED',
      reason: 'Invalid meter',
    }));

    const initial = await payBill.pay({
      accountId: SEED_ACCOUNT_ID,
      serviceId: SEED_SERVICE_ID,
      subscriberRef: 'SUB-HC3',
      idempotencyKey: 'hc3-key',
    });

    await processor.process(initial.paymentId);

    const saved = await dataSource
      .getRepository(PaymentEntity)
      .findOneByOrFail({ id: initial.paymentId });
    expect(saved.state).toBe(PaymentState.REFUNDED);
    expect(saved.failureReason).toContain('Invalid meter');
    expect(fakeWallet.releaseHold).toHaveBeenCalledTimes(1);
    expect(
      fakeWallet
        .getBalance(SEED_ACCOUNT_ID)
        .available.equals(Money.of('400.00')),
    ).toBe(true);
    expect(fakeWallet.getBalance(SEED_ACCOUNT_ID).held.isZero()).toBe(true);
  });

  it('HC4: concurrent payments exceeding balance yield one FUNDS_HELD, one REJECTED, and non-negative balance', async () => {
    const [r1, r2] = await Promise.all([
      payBill.pay({
        accountId: SEED_ACCOUNT_ID,
        serviceId: SEED_SERVICE_ID,
        subscriberRef: 'SUB-HC4-A',
        idempotencyKey: 'hc4-key-1',
      }),
      payBill.pay({
        accountId: SEED_ACCOUNT_ID,
        serviceId: SEED_SERVICE_ID,
        subscriberRef: 'SUB-HC4-B',
        idempotencyKey: 'hc4-key-2',
      }),
    ]);

    const states = [r1.state, r2.state].sort();
    expect(states).toEqual([PaymentState.FUNDS_HELD, PaymentState.REJECTED]);

    const balance = fakeWallet.getBalance(SEED_ACCOUNT_ID);
    expect(balance.available.isNegative()).toBe(false);
    expect(balance.available.equals(Money.of('47.50'))).toBe(true);
    expect(balance.held.equals(Money.of('352.50'))).toBe(true);

    const rows = await dataSource.getRepository(PaymentEntity).find();
    expect(rows).toHaveLength(2);
    expect(rows.map((r) => r.state).sort()).toEqual([
      PaymentState.FUNDS_HELD,
      PaymentState.REJECTED,
    ]);
  });

  it('HC1 concurrent: two simultaneous pay() calls with same idempotencyKey produce one payment row', async () => {
    const cmd = {
      accountId: SEED_ACCOUNT_ID,
      serviceId: SEED_SERVICE_ID,
      subscriberRef: 'SUB-HC1-CONC',
      idempotencyKey: 'hc1-conc-key',
    };

    const settled = await Promise.allSettled([
      payBill.pay(cmd),
      payBill.pay(cmd),
    ]);

    const fulfilled = settled.filter(
      (
        item,
      ): item is PromiseFulfilledResult<
        Awaited<ReturnType<PayBillService['pay']>>
      > => item.status === 'fulfilled',
    );
    const rejected = settled.filter(
      (item): item is PromiseRejectedResult => item.status === 'rejected',
    );

    expect(fulfilled.length).toBeGreaterThanOrEqual(1);
    if (fulfilled.length === 2) {
      expect(fulfilled[1].value.paymentId).toBe(fulfilled[0].value.paymentId);
    } else {
      expect(rejected).toHaveLength(1);
      expect(rejected[0].reason).toBeInstanceOf(IdempotencyInProgressError);
    }

    expect(await dataSource.getRepository(PaymentEntity).count()).toBe(1);
  });
});
