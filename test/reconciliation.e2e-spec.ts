import request from 'supertest';
import { DataSource } from 'typeorm';
import { Role } from '../src/modules/auth/domain/role.enum';
import {
  ReconciliationScheduler,
  ReconciliationService,
} from '../src/modules/reconciliation';
import { FakeClock } from '../src/common/testing/fake-clock';
import { MockBillers, startMocks } from './support/mock-billers';
import { applyEnv, createTestContext, TestContext } from './support/test-app';

describe('Reconciliation against settlement files', () => {
  let mocks: MockBillers;
  let context: TestContext;
  let dataSource: DataSource;
  let reconciliation: ReconciliationService;
  const date = '2026-12-17';

  const listed = (reference: string, amount = '350.00') =>
    mocks.control('/control/electroco/settlement', { reference, amount });

  const seedScenario = async () => {
    const now = context.clock.now();
    const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    context.store.seed({
      paymentRef: 'PL-MATCH',
      billerCode: 'electroco',
      state: 'COMPLETED',
    });
    context.store.seed({
      paymentRef: 'PL-MISSING',
      billerCode: 'electroco',
      state: 'COMPLETED',
    });
    context.store.seed({
      paymentRef: 'PL-FAILED',
      billerCode: 'electroco',
      state: 'FAILED',
    });
    context.store.seed({
      paymentRef: 'PL-WRONG',
      billerCode: 'electroco',
      state: 'COMPLETED',
    });
    context.store.seed({
      paymentRef: 'PL-UNK-PAID',
      billerCode: 'electroco',
      state: 'UNKNOWN',
      sentToBillerAt: twoHoursAgo,
    });
    context.store.seed({
      paymentRef: 'PL-UNK-GONE',
      billerCode: 'electroco',
      state: 'UNKNOWN',
      sentToBillerAt: twoHoursAgo,
    });
    context.store.seed({
      paymentRef: 'PL-UNK-NEW',
      billerCode: 'electroco',
      state: 'UNKNOWN',
      sentToBillerAt: now,
    });
    await listed('PL-MATCH');
    await listed('PL-FAILED');
    await listed('PL-WRONG', '340.00');
    await listed('PL-UNK-PAID');
    await listed('PL-GHOST');
  };

  beforeAll(async () => {
    mocks = await startMocks();
    applyEnv(mocks.env);
    context = await createTestContext();
    dataSource = context.app.get(DataSource);
    reconciliation = context.app.get(ReconciliationService);
  });

  afterAll(async () => {
    await context?.app.close();
    await mocks?.stop();
  });

  beforeEach(async () => {
    await mocks.control('/control/reset');
    await context.resetTables();
  });

  describe('hard case 7: the settlement file lists a payment PayLink has as Failed', () => {
    it('flags the difference in the report for support', async () => {
      await seedScenario();
      const result = await reconciliation.reconcile('electroco', date);
      const support = await context.staffToken(Role.SUPPORT);

      expect(result).toMatchObject({
        status: 'IMPORTED',
        matched: 2,
        resolved: 2,
      });

      const report = await request(context.app.getHttpServer())
        .get(`/reconciliation/reports/${date}`)
        .set('Authorization', `Bearer ${support}`)
        .expect(200);
      const section = report.body.billers.find(
        (biller: { billerCode: string }) => biller.billerCode === 'electroco',
      );
      expect(section.status).toBe('HAS_DIFFERENCES');
      const byRef = Object.fromEntries(
        section.differences.map(
          (difference: { paymentRef: string; differenceType: string }) => [
            difference.paymentRef,
            difference.differenceType,
          ],
        ),
      );
      expect(byRef).toEqual({
        'PL-FAILED': 'BILLER_ONLY',
        'PL-MISSING': 'PAYLINK_ONLY',
        'PL-WRONG': 'AMOUNT_MISMATCH',
        'PL-GHOST': 'UNKNOWN_REFERENCE',
      });
      expect(
        section.differences.every(
          (difference: { reviewStatus: string }) =>
            difference.reviewStatus === 'OPEN',
        ),
      ).toBe(true);
    });
  });

  it('resolves Unknown payments from the file: listed ones complete, absent old ones fail, recent ones wait', async () => {
    await seedScenario();
    await reconciliation.reconcile('electroco', date);
    await context.drainOutbox();

    expect(context.store.get('PL-UNK-PAID')?.state).toBe('COMPLETED');
    expect(context.store.get('PL-UNK-GONE')?.state).toBe('REFUNDED');
    expect(context.store.get('PL-UNK-NEW')?.state).toBe('UNKNOWN');
    expect(context.store.get('PL-FAILED')?.state).toBe('FAILED');
  });

  it('shows a fully matched section, a missing-file section and is idempotent per biller and date', async () => {
    context.store.seed({
      paymentRef: 'PL-OK',
      billerCode: 'aquaco',
      state: 'COMPLETED',
    });
    await mocks.control('/control/aquaco/settlement', {
      reference: 'PL-OK',
      amount: '350.00',
    });
    const first = await reconciliation.reconcile('aquaco', date);
    const second = await reconciliation.reconcile('aquaco', date);
    const report = await reconciliation.buildReport(date);

    expect(first).toMatchObject({
      status: 'IMPORTED',
      matched: 1,
      differences: 0,
    });
    expect(second.status).toBe('ALREADY_IMPORTED');
    const statuses = Object.fromEntries(
      report.billers.map((biller) => [biller.billerCode, biller.status]),
    );
    expect(statuses).toEqual({
      electroco: 'FILE_MISSING',
      aquaco: 'FULLY_MATCHED',
      topupnet: 'FILE_MISSING',
    });
  });

  it('stores the imported settlement entries', async () => {
    await listed('PL-A');
    await listed('PL-B', '12.50');
    await reconciliation.reconcile('electroco', date);
    const entries = await dataSource.query(
      `SELECT payment_ref, amount FROM settlement_entry ORDER BY payment_ref`,
    );
    expect(entries).toEqual([
      { payment_ref: 'PL-A', amount: '350.00' },
      { payment_ref: 'PL-B', amount: '12.50' },
    ]);
  });

  it('does not import anything when the biller cannot deliver the file', async () => {
    await mocks.control('/control/electroco/mode', { mode: 'down' });
    await expect(
      reconciliation.reconcile('electroco', date),
    ).rejects.toBeDefined();
    const files = await dataSource.query(
      `SELECT count(*)::int AS total FROM settlement_file`,
    );
    expect(files[0].total).toBe(0);
  });

  describe('APIs', () => {
    it('runs reconciliation on demand and lets support review a difference once, with an audit entry', async () => {
      await seedScenario();
      const support = await context.staffToken(Role.SUPPORT);
      const run = await request(context.app.getHttpServer())
        .post('/reconciliation/runs')
        .set('Authorization', `Bearer ${support}`)
        .send({ date, billerCode: 'electroco' })
        .expect(201);
      expect(run.body[0]).toMatchObject({
        billerCode: 'electroco',
        status: 'IMPORTED',
      });

      const open = await request(context.app.getHttpServer())
        .get(
          `/reconciliation/differences?reviewStatus=OPEN&billerCode=electroco&date=${date}`,
        )
        .set('Authorization', `Bearer ${support}`)
        .expect(200);
      expect(open.body).toHaveLength(4);

      const id = open.body[0].id as string;
      const reviewed = await request(context.app.getHttpServer())
        .patch(`/reconciliation/differences/${id}/review`)
        .set('Authorization', `Bearer ${support}`)
        .send({ note: 'Confirmed with ElectroCo by phone' })
        .expect(200);
      expect(reviewed.body).toMatchObject({
        reviewStatus: 'REVIEWED',
        note: 'Confirmed with ElectroCo by phone',
      });
      await request(context.app.getHttpServer())
        .patch(`/reconciliation/differences/${id}/review`)
        .set('Authorization', `Bearer ${support}`)
        .send({})
        .expect(409);
      const audit = await dataSource.query(
        `SELECT count(*)::int AS total FROM audit_log WHERE action = 'RECONCILIATION_DIFFERENCE_REVIEWED' AND entity_id = $1`,
        [id],
      );
      expect(audit[0].total).toBe(1);
    });

    it('rejects bad input and unauthorised roles', async () => {
      const support = await context.staffToken(Role.SUPPORT);
      const customer = await context.customer();
      await request(context.app.getHttpServer())
        .get(`/reconciliation/reports/${date}`)
        .expect(401);
      await request(context.app.getHttpServer())
        .get(`/reconciliation/reports/${date}`)
        .set('Authorization', `Bearer ${customer.token}`)
        .expect(403);
      await request(context.app.getHttpServer())
        .get('/reconciliation/reports/not-a-date')
        .set('Authorization', `Bearer ${support}`)
        .expect(400);
      await request(context.app.getHttpServer())
        .post('/reconciliation/runs')
        .set('Authorization', `Bearer ${support}`)
        .send({ date, billerCode: 'nobody' })
        .expect(400);
      await request(context.app.getHttpServer())
        .post('/reconciliation/runs')
        .set('Authorization', `Bearer ${support}`)
        .send({ date: 'yesterday' })
        .expect(400);
    });
  });

  describe('nightly scheduler', () => {
    it('waits until the configured Cairo time and then reconciles the previous Cairo day for every biller', async () => {
      const scheduler = context.app.get(ReconciliationScheduler);
      (context.clock as FakeClock).set(new Date('2026-12-17T23:00:00Z'));
      expect(await scheduler.runNightly()).toBe(0);

      (context.clock as FakeClock).set(new Date('2026-12-17T23:45:00Z'));
      expect(await scheduler.runNightly()).toBe(3);
      const files = await dataSource.query(
        `SELECT DISTINCT settlement_date::text AS settlement_date FROM settlement_file`,
      );
      expect(files).toEqual([{ settlement_date: '2026-12-17' }]);

      expect(await scheduler.runNightly()).toBe(0);
    });
  });
});
