import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { Clock } from '../src/common/domain/clock';
import { UnitOfWork } from '../src/common/infrastructure/unit-of-work';
import { FakeClock } from '../src/common/testing/fake-clock';
import {
  BeginResult,
  IdempotencyService,
} from '../src/modules/payment/application/idempotency.service';
import { IDEMPOTENCY_TTL_HOURS } from '../src/modules/payment/domain/idempotency';
import {
  IdempotencyConflictError,
  IdempotencyInProgressError,
} from '../src/modules/payment/domain/idempotency.errors';
import { IdempotencyRecordEntity } from '../src/modules/payment/infrastructure/idempotency-record.entity';

const BASE_NOW = new Date('2026-12-01T10:00:00Z');
const TWENTY_FOUR_HOURS_MS = IDEMPOTENCY_TTL_HOURS * 60 * 60 * 1000;
const PAYMENT_ID = '11111111-1111-4111-8111-111111111111';
const SEED_ACCOUNT_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SEED_BILLER_ID = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const SEED_SERVICE_ID = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';

const delay = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

describe('IdempotencyService (e2e, real Postgres)', () => {
  let app: INestApplication;
  let dataSource: DataSource;
  let uow: UnitOfWork;
  let service: IdempotencyService;
  const fakeClock = new FakeClock(BASE_NOW);

  async function seedPayment(paymentId: string): Promise<void> {
    const suffix = randomUUID().replace(/-/g, '').slice(0, 12).toUpperCase();
    await dataSource.query(
      `INSERT INTO "account" ("account_id", "account_type", "full_name", "phone")
       VALUES ($1, $2, $3, $4)
       ON CONFLICT DO NOTHING`,
      [SEED_ACCOUNT_ID, 'CUSTOMER', 'Idempotency Test User', '+201000000099'],
    );
    await dataSource.query(
      `INSERT INTO "biller" ("biller_id", "name", "protocol")
       VALUES ($1, $2, $3)
       ON CONFLICT DO NOTHING`,
      [SEED_BILLER_ID, 'Idempotency Test Biller', 'REST_JSON'],
    );
    await dataSource.query(
      `INSERT INTO "biller_service" ("service_id", "biller_id", "service_type", "name", "min_amount", "max_amount")
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT DO NOTHING`,
      [
        SEED_SERVICE_ID,
        SEED_BILLER_ID,
        'ELECTRICITY',
        'Idempotency Test Service',
        '5.00',
        '10000.00',
      ],
    );
    await dataSource.query(
      `INSERT INTO "payment" (
         "payment_id",
         "payment_ref",
         "idempotency_key",
         "account_id",
         "biller_id",
         "service_id",
         "subscriber_ref",
         "state",
         "bill_amount",
         "service_fee",
         "total_amount"
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        paymentId,
        `PL-${suffix}`,
        `seed-${suffix}`,
        SEED_ACCOUNT_ID,
        SEED_BILLER_ID,
        SEED_SERVICE_ID,
        `SUB-${suffix}`,
        'INITIATED',
        '350.00',
        '2.50',
        '352.50',
      ],
    );
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      providers: [IdempotencyService],
    })
      .overrideProvider(Clock)
      .useValue(fakeClock)
      .compile();

    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    dataSource = app.get(DataSource);
    await dataSource.runMigrations();
    uow = app.get(UnitOfWork);
    service = app.get(IdempotencyService);
  });

  beforeEach(async () => {
    fakeClock.set(BASE_NOW);
    await dataSource.query(
      'TRUNCATE TABLE "idempotency_record", "payment" CASCADE',
    );
  });

  afterAll(async () => {
    await app?.close();
  });

  it('creates one IN_PROGRESS row and returns PROCEED on first begin', async () => {
    const result = await uow.run((tx) =>
      service.begin('acc-1', 'key-1', { amount: '352.50' }, tx),
    );

    expect(result).toEqual({
      outcome: 'PROCEED',
      recordId: expect.any(String),
    });

    const rows = await dataSource.getRepository(IdempotencyRecordEntity).find();
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('IN_PROGRESS');
    if (result.outcome !== 'PROCEED') {
      throw new Error('Expected PROCEED');
    }
    expect(rows[0].id).toBe(result.recordId);
  });

  it('rejects with IdempotencyInProgressError when record is IN_PROGRESS', async () => {
    const body = { billerId: 'elec', amount: '352.50' };
    await uow.run((tx) => service.begin('acc-1', 'key-1', body, tx));

    await expect(
      uow.run((tx) => service.begin('acc-1', 'key-1', body, tx)),
    ).rejects.toBeInstanceOf(IdempotencyInProgressError);
  });

  it('rejects with IdempotencyConflictError when body differs for same scope and key', async () => {
    await uow.run((tx) =>
      service.begin('acc-1', 'key-1', { amount: '352.50' }, tx),
    );

    await expect(
      uow.run((tx) => service.begin('acc-1', 'key-1', { amount: '352.5' }, tx)),
    ).rejects.toBeInstanceOf(IdempotencyConflictError);
  });

  it('returns REPLAY with stored paymentId and snapshot after complete', async () => {
    const body = { billerId: 'elec', amount: '352.50' };
    const snapshot = {
      paymentId: PAYMENT_ID,
      status: 'COMPLETED',
      amount: '352.50',
    };

    const first = await uow.run((tx) =>
      service.begin('acc-1', 'key-1', body, tx),
    );
    if (first.outcome !== 'PROCEED') {
      throw new Error('Expected PROCEED');
    }

    await seedPayment(PAYMENT_ID);
    await uow.run((tx) =>
      service.complete(first.recordId, PAYMENT_ID, snapshot, tx),
    );

    const replay = await uow.run((tx) =>
      service.begin('acc-1', 'key-1', body, tx),
    );
    expect(replay).toEqual({
      outcome: 'REPLAY',
      paymentId: PAYMENT_ID,
      responseSnapshot: snapshot,
    });
  });

  it('treats same key under different scope as independent', async () => {
    const body = { amount: '100.00' };

    const first = await uow.run((tx) =>
      service.begin('acc-1', 'shared-key', body, tx),
    );
    const second = await uow.run((tx) =>
      service.begin('acc-2', 'shared-key', body, tx),
    );

    expect(first.outcome).toBe('PROCEED');
    expect(second.outcome).toBe('PROCEED');
    if (first.outcome !== 'PROCEED' || second.outcome !== 'PROCEED') {
      throw new Error('Expected PROCEED');
    }
    expect(second.recordId).not.toBe(first.recordId);
    expect(
      await dataSource.getRepository(IdempotencyRecordEntity).count(),
    ).toBe(2);
  });

  it('reuses expired record in place keeping primary key after 24 hours', async () => {
    const body = { billerId: 'water', amount: '75.00' };

    const first = await uow.run((tx) =>
      service.begin('acc-1', 'key-1', body, tx),
    );
    if (first.outcome !== 'PROCEED') {
      throw new Error('Expected PROCEED');
    }

    await seedPayment(PAYMENT_ID);
    await uow.run((tx) =>
      service.complete(
        first.recordId,
        PAYMENT_ID,
        { paymentId: PAYMENT_ID },
        tx,
      ),
    );

    fakeClock.advance(TWENTY_FOUR_HOURS_MS);

    const retried = await uow.run((tx) =>
      service.begin('acc-1', 'key-1', body, tx),
    );

    expect(retried).toEqual({
      outcome: 'PROCEED',
      recordId: first.recordId,
    });

    const rows = await dataSource.getRepository(IdempotencyRecordEntity).find();
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe('IN_PROGRESS');
    expect(rows[0].expiresAt.getTime()).toBe(
      BASE_NOW.getTime() + 2 * TWENTY_FOUR_HOURS_MS,
    );
  });

  it('rolls back inserted row when transaction throws so a later begin proceeds', async () => {
    const body = { amount: '50.00' };

    await expect(
      uow.run(async (tx) => {
        await service.begin('acc-1', 'key-1', body, tx);
        throw new Error('simulated failure');
      }),
    ).rejects.toThrow('simulated failure');

    expect(
      await dataSource.getRepository(IdempotencyRecordEntity).count(),
    ).toBe(0);

    const next = await uow.run((tx) =>
      service.begin('acc-1', 'key-1', body, tx),
    );
    expect(next.outcome).toBe('PROCEED');
  });

  it('handles concurrent begin calls by letting one proceed and rejecting the other as IN_PROGRESS', async () => {
    const body = { amount: '200.00' };
    let signalFirstInserted!: () => void;
    const firstInserted = new Promise<void>((resolve) => {
      signalFirstInserted = resolve;
    });

    type SettledOutcome =
      { ok: true; value: BeginResult } | { ok: false; error: unknown };

    const firstTx = uow.run(async (tx) => {
      const result = await service.begin('acc-1', 'key-1', body, tx);
      signalFirstInserted();
      await delay(50);
      return result;
    });

    const secondTx = (async () => {
      await firstInserted;
      return uow.run((tx) => service.begin('acc-1', 'key-1', body, tx));
    })();

    const outcomes: SettledOutcome[] = await Promise.all([
      firstTx.then(
        (value): SettledOutcome => ({ ok: true, value }),
        (error: unknown): SettledOutcome => ({ ok: false, error }),
      ),
      secondTx.then(
        (value): SettledOutcome => ({ ok: true, value }),
        (error: unknown): SettledOutcome => ({ ok: false, error }),
      ),
    ]);

    const succeeded = outcomes.filter(
      (item): item is { ok: true; value: BeginResult } => item.ok,
    );
    const failed = outcomes.filter(
      (item): item is { ok: false; error: unknown } => !item.ok,
    );

    expect(succeeded).toHaveLength(1);
    expect(succeeded[0].value.outcome).toBe('PROCEED');
    expect(failed).toHaveLength(1);
    expect(failed[0].error).toBeInstanceOf(IdempotencyInProgressError);
    expect(
      await dataSource.getRepository(IdempotencyRecordEntity).count(),
    ).toBe(1);
  });
});
