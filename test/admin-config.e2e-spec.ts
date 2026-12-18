import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { UnitOfWork } from '../src/common/infrastructure/unit-of-work';
import { AuditLogEntity } from '../src/modules/audit/infrastructure/audit-log.entity';
import { createAdminToken } from './helpers/admin';

describe('Admin config + reporting (e2e, real Postgres)', () => {
  let app: INestApplication;
  let uow: UnitOfWork;
  let adminToken: string;
  let customerToken: string;
  let sequence = 0;

  const nextPhone = (prefix: string) =>
    `+${prefix}${Date.now().toString().slice(-6)}${String(sequence++).padStart(2, '0')}`;
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    uow = app.get(UnitOfWork);
    adminToken = await createAdminToken(app, uow, nextPhone('20189'));
    const registered = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        fullName: 'Config Customer',
        phone: nextPhone('20155'),
        password: 'Password1',
      })
      .expect(201);
    customerToken = registered.body.accessToken as string;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('denies non-admin config edits', async () => {
    await request(app.getHttpServer())
      .patch('/admin/config/limits')
      .set(auth(customerToken))
      .send({ key: 'MIN_SINGLE_PAYMENT', value: '10.00' })
      .expect(403);
  });

  it('lists fees, validates rules, and persists an audited override', async () => {
    const initial = await request(app.getHttpServer())
      .get('/admin/config/fees')
      .set(auth(adminToken))
      .expect(200);
    expect(initial.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          serviceType: 'ELECTRICITY',
          billerId: null,
          rule: expect.objectContaining({
            kind: 'FIXED',
            amount: '2.50',
          }),
        }),
      ]),
    );

    await request(app.getHttpServer())
      .put('/admin/config/fees')
      .set(auth(adminToken))
      .send({ serviceType: 'WATER', rule: { kind: 'UNKNOWN' } })
      .expect(400);

    await request(app.getHttpServer())
      .put('/admin/config/fees')
      .set(auth(adminToken))
      .send({
        serviceType: 'WATER',
        rule: { kind: 'FIXED', amount: '3.75' },
      })
      .expect(200);

    const after = await request(app.getHttpServer())
      .get('/admin/config/fees')
      .set(auth(adminToken))
      .expect(200);
    expect(after.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          serviceType: 'WATER',
          billerId: null,
          rule: expect.objectContaining({
            kind: 'FIXED',
            amount: '3.75',
          }),
        }),
      ]),
    );
  });

  it('updates limits and promotions without redeploying, with audit records', async () => {
    await request(app.getHttpServer())
      .patch('/admin/config/limits')
      .set(auth(adminToken))
      .send({ key: 'NOT_A_LIMIT', value: '10.00' })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/admin/config/limits')
      .set(auth(adminToken))
      .send({ key: 'MIN_SINGLE_PAYMENT', value: '6.00' })
      .expect(200);

    const limits = await request(app.getHttpServer())
      .get('/admin/config/limits')
      .set(auth(adminToken))
      .expect(200);
    expect(limits.body.minSinglePayment).toBe('6.00');

    const biller = await request(app.getHttpServer())
      .post('/admin/billers')
      .set(auth(adminToken))
      .send({ name: `Promo Biller ${Date.now()}`, protocol: 'REST_JSON' })
      .expect(201);
    const billerId = biller.body.id as string;

    await request(app.getHttpServer())
      .put('/admin/config/promotions')
      .set(auth(adminToken))
      .send({
        billerId,
        startDate: '2026-12-01',
        endDate: '2026-12-31',
        active: true,
      })
      .expect(200);

    const promotions = await request(app.getHttpServer())
      .get('/admin/config/promotions')
      .query({ billerId })
      .set(auth(adminToken))
      .expect(200);
    expect(promotions.body[0]).toEqual(
      expect.objectContaining({ billerId, active: true }),
    );

    const audit = await uow.run((tx) =>
      tx.getRepository(AuditLogEntity).find(),
    );
    expect(audit.map((row) => row.action)).toEqual(
      expect.arrayContaining([
        'FEE_RULE_CHANGED',
        'SYSTEM_LIMIT_CHANGED',
        'PROMOTION_CHANGED',
      ]),
    );
  });

  it('returns daily totals for the requested Cairo date', async () => {
    const report = await request(app.getHttpServer())
      .get('/admin/reports/daily-totals')
      .query({ date: '2026-12-14' })
      .set(auth(adminToken))
      .expect(200);
    expect(report.body).toEqual(
      expect.objectContaining({
        date: '2026-12-14',
        billers: expect.any(Array),
        totals: expect.objectContaining({
          paymentsCompletedCount: expect.any(Number),
          paymentsCompletedTotal: expect.any(String),
          feesTotal: expect.any(String),
          commissionsTotal: expect.any(String),
          failures: expect.objectContaining({
            failed: expect.any(Number),
            rejected: expect.any(Number),
            unknown: expect.any(Number),
          }),
        }),
      }),
    );

    await request(app.getHttpServer())
      .get('/admin/reports/daily-totals')
      .query({ date: '14-12-2026' })
      .set(auth(adminToken))
      .expect(400);
  });
});
