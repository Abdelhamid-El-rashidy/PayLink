import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { UnitOfWork } from '../src/common/infrastructure/unit-of-work';
import { AuditLogEntity } from '../src/modules/audit/infrastructure/audit-log.entity';
import { createAdminToken } from './helpers/admin';

describe('Biller catalog (e2e, real Postgres)', () => {
  let app: INestApplication;
  let uow: UnitOfWork;
  let adminToken: string;
  let customerToken: string;
  let sequence = 0;

  const nextPhone = (prefix: string) =>
    `+${prefix}${Date.now().toString().slice(-6)}${String(sequence++).padStart(2, '0')}`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    uow = app.get(UnitOfWork);
    adminToken = await createAdminToken(app, uow, nextPhone('20188'));
    const registered = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        fullName: 'Catalog Customer',
        phone: nextPhone('20155'),
        password: 'Password1',
      })
      .expect(201);
    customerToken = registered.body.accessToken as string;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('denies non-admins on admin catalog endpoints', async () => {
    await request(app.getHttpServer())
      .post('/admin/billers')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ name: 'Forbidden', protocol: 'REST_JSON' })
      .expect(403);
  });

  it('creates a biller and service, lists them publicly, and audits changes', async () => {
    const biller = await request(app.getHttpServer())
      .post('/admin/billers')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: `ElectroCo ${Date.now()}`, protocol: 'REST_JSON' })
      .expect(201);
    const billerId = biller.body.id as string;

    await request(app.getHttpServer())
      .post(`/admin/billers/${billerId}/services`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        serviceType: 'ELECTRICITY',
        name: 'Electricity',
        minAmount: '5.00',
        maxAmount: '10000.00',
        fields: [
          { key: 'meter', label: 'Meter number' },
          { key: 'meter', label: 'Duplicate meter' },
        ],
      })
      .expect(400);

    const service = await request(app.getHttpServer())
      .post(`/admin/billers/${billerId}/services`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        serviceType: 'ELECTRICITY',
        name: 'Electricity',
        minAmount: '5.00',
        maxAmount: '10000.00',
        fields: [{ key: 'meter', label: 'Meter number' }],
      })
      .expect(201);
    expect(service.body.fields[0].key).toBe('meter');

    const listed = await request(app.getHttpServer())
      .get('/billers')
      .expect(200);
    expect(listed.body).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          billerId,
          services: expect.arrayContaining([
            expect.objectContaining({
              serviceId: service.body.id,
              fields: expect.arrayContaining([
                expect.objectContaining({ key: 'meter' }),
              ]),
            }),
          ]),
        }),
      ]),
    );

    await request(app.getHttpServer())
      .patch(`/admin/billers/${billerId}/active`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ active: false })
      .expect(200);

    const afterDisable = await request(app.getHttpServer())
      .get('/billers')
      .expect(200);
    expect(afterDisable.body).not.toEqual(
      expect.arrayContaining([expect.objectContaining({ billerId })]),
    );

    const audit = await uow.run((tx) =>
      tx.getRepository(AuditLogEntity).find({
        where: { entityId: billerId },
      }),
    );
    expect(audit.map((row) => row.action)).toEqual(
      expect.arrayContaining(['BILLER_CREATED', 'BILLER_ACTIVE_CHANGED']),
    );
  });
});
