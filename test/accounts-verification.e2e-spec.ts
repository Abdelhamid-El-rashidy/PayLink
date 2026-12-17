import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { UnitOfWork } from '../src/common/infrastructure/unit-of-work';
import { AccountSecurityPort } from '../src/modules/fees-commissions';

describe('Accounts + OTP verification (e2e, real Postgres)', () => {
  let app: INestApplication;
  const phone = `+20177${Date.now().toString().slice(-7)}`;
  let token: string;
  let accountId: string;
  let uow: UnitOfWork;
  let security: AccountSecurityPort;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    uow = app.get(UnitOfWork);
    security = app.get(AccountSecurityPort);

    const reg = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ fullName: 'Verify Me', phone, password: 'Password1' })
      .expect(201);
    token = reg.body.accessToken;
    accountId = reg.body.user.accountId;
  });

  afterAll(async () => {
    await app?.close();
  });

  it('shows BASIC account with 5000 daily limit metadata', async () => {
    const res = await request(app.getHttpServer())
      .get('/accounts/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

    expect(res.body).toMatchObject({
      type: 'CUSTOMER',
      verificationLevel: 'BASIC',
      phone,
      dailyLimit: '5000.00',
      currency: 'EGP',
    });
  });

  it('requests OTP and verifies account (happy path)', async () => {
    const requested = await request(app.getHttpServer())
      .post('/accounts/me/verification/request-otp')
      .set('Authorization', `Bearer ${token}`)
      .expect(201);

    expect(requested.body.status).toBe('otp_sent');
    expect(requested.body.expiresAt).toEqual(expect.any(String));
    expect(requested.body.devOtpCode).toMatch(/^\d{6}$/);

    const confirmed = await request(app.getHttpServer())
      .post('/accounts/me/verification/confirm')
      .set('Authorization', `Bearer ${token}`)
      .send({ code: requested.body.devOtpCode })
      .expect(201);

    expect(confirmed.body).toMatchObject({
      status: 'verified',
      verificationLevel: 'VERIFIED',
      dailyLimit: '30000.00',
    });

    const me = await request(app.getHttpServer())
      .get('/accounts/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(me.body.verificationLevel).toBe('VERIFIED');
    expect(me.body.dailyLimit).toBe('30000.00');
  });

  it('returns already verified on repeat request', async () => {
    const requested = await request(app.getHttpServer())
      .post('/accounts/me/verification/request-otp')
      .set('Authorization', `Bearer ${token}`)
      .expect(201);
    expect(requested.body).toMatchObject({
      status: 'already_verified',
      verificationLevel: 'VERIFIED',
    });
  });

  it('rejects wrong OTP and allows requesting a new one', async () => {
    const phone2 = `+20178${Date.now().toString().slice(-7)}`;
    const reg = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ fullName: 'Wrong OTP', phone: phone2, password: 'Password1' })
      .expect(201);
    const token2 = reg.body.accessToken as string;

    const requested = await request(app.getHttpServer())
      .post('/accounts/me/verification/request-otp')
      .set('Authorization', `Bearer ${token2}`)
      .expect(201);

    const bad = await request(app.getHttpServer())
      .post('/accounts/me/verification/confirm')
      .set('Authorization', `Bearer ${token2}`)
      .send({ code: '000000' })
      .expect(400);
    expect(bad.body.error.code).toBe('OTP_INVALID_OR_EXPIRED');

    const requested2 = await request(app.getHttpServer())
      .post('/accounts/me/verification/request-otp')
      .set('Authorization', `Bearer ${token2}`)
      .expect(201);
    expect(requested2.body.status).toBe('otp_sent');
    expect(requested2.body.devOtpCode).toMatch(/^\d{6}$/);
    expect(requested2.body.devOtpCode).not.toBe(requested.body.devOtpCode);
  });

  it('rejects a confirm with no OTP requested and a malformed code', async () => {
    const phone3 = `+20179${Date.now().toString().slice(-7)}`;
    const reg = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ fullName: 'No OTP', phone: phone3, password: 'Password1' })
      .expect(201);
    const token3 = reg.body.accessToken as string;

    const missing = await request(app.getHttpServer())
      .post('/accounts/me/verification/confirm')
      .set('Authorization', `Bearer ${token3}`)
      .send({ code: '123456' })
      .expect(400);
    expect(missing.body.error.code).toBe('OTP_INVALID_OR_EXPIRED');

    const malformed = await request(app.getHttpServer())
      .post('/accounts/me/verification/confirm')
      .set('Authorization', `Bearer ${token3}`)
      .send({ code: '12a456' })
      .expect(400);
    expect(malformed.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('audits OTP request and account verification in the same transaction', async () => {
    const rows = await uow.run((tx) =>
      tx.query(
        'SELECT action FROM audit_log WHERE entity_id = $1 ORDER BY created_at',
        [accountId],
      ),
    );
    expect(rows.map((row: { action: string }) => row.action)).toEqual([
      'OTP_REQUESTED',
      'ACCOUNT_VERIFIED',
    ]);
  });

  it('exposes the real account security state to fraud checks', async () => {
    await expect(security.getSecurityState(accountId)).resolves.toMatchObject({
      status: 'ACTIVE',
      verificationLevel: 'VERIFIED',
    });

    const until = new Date(Date.now() + 10 * 60 * 1000);
    await uow.run((tx) =>
      security.blockUntil(accountId, until, 'velocity check', tx),
    );
    const blocked = await security.getSecurityState(accountId);
    expect(blocked.status).toBe('BLOCKED');
    expect(blocked.blockedUntil?.toISOString()).toBe(until.toISOString());
  });

  it('requires auth', async () => {
    await request(app.getHttpServer()).get('/accounts/me').expect(401);
  });
});
