import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

describe('Accounts + OTP verification (e2e, real Postgres)', () => {
  let app: INestApplication;
  const phone = `+20177${Date.now().toString().slice(-7)}`;
  let token: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();

    const reg = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ fullName: 'Verify Me', phone, password: 'Password1' })
      .expect(201);
    token = reg.body.accessToken;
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

  it('requires auth', async () => {
    await request(app.getHttpServer()).get('/accounts/me').expect(401);
  });
});
