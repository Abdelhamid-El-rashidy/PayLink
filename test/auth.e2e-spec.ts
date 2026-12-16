import { Controller, Get, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { CurrentUser } from '../src/common/api/current-user.decorator';
import { Roles } from '../src/common/api/roles.decorator';
import { AuthenticatedUser } from '../src/modules/auth/domain/auth.types';
import { Role } from '../src/modules/auth/domain/role.enum';

@Controller('__auth_probe')
class AuthProbeController {
  @Get('me')
  me(@CurrentUser() user: AuthenticatedUser) {
    return user;
  }

  @Roles(Role.ADMIN)
  @Get('admin-only')
  adminOnly() {
    return { ok: true };
  }
}

describe('Auth/RBAC (e2e, real Postgres)', () => {
  let app: INestApplication;
  const phone = `+20155${Date.now().toString().slice(-7)}`;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
      controllers: [AuthProbeController],
    }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('registers a customer with an empty wallet and returns a JWT', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ fullName: 'Test Customer', phone, password: 'Password1' })
      .expect(201);

    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({
      role: Role.CUSTOMER,
      phone,
      fullName: 'Test Customer',
      verificationLevel: 'BASIC',
    });
    expect(res.body.wallet).toMatchObject({
      currency: 'EGP',
      availableBalance: '0.00',
      heldBalance: '0.00',
    });
  });

  it('rejects duplicate phone registration', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ fullName: 'Dup Customer', phone, password: 'Password1' })
      .expect(409);

    expect(res.body.error.code).toBe('PHONE_ALREADY_REGISTERED');
  });

  it('rejects weak passwords with a clear validation error', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({
        fullName: 'Weak Pass',
        phone: `+20156${Date.now().toString().slice(-7)}`,
        password: 'short',
      })
      .expect(400);

    expect(res.body.error.code).toBe('VALIDATION_FAILED');
  });

  it('logs in with correct credentials and returns role in token', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ phone, password: 'Password1' })
      .expect(200);

    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({ role: Role.CUSTOMER, phone });
  });

  it('rejects wrong credentials with a generic error', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ phone, password: 'WrongPassword1' })
      .expect(401);

    expect(res.body.error).toMatchObject({
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid phone number or password',
    });
  });

  it('requires auth for protected routes and enforces roles', async () => {
    await request(app.getHttpServer()).get('/__auth_probe/me').expect(401);

    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ phone, password: 'Password1' })
      .expect(200);
    const token = login.body.accessToken as string;

    const me = await request(app.getHttpServer())
      .get('/__auth_probe/me')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(me.body).toMatchObject({ role: Role.CUSTOMER, phone });

    const forbidden = await request(app.getHttpServer())
      .get('/__auth_probe/admin-only')
      .set('Authorization', `Bearer ${token}`)
      .expect(403);
    expect(forbidden.body.error.code).toBe('FORBIDDEN');
  });
});
