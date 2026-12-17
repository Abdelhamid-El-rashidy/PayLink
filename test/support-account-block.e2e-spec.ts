import * as bcrypt from 'bcrypt';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { UnitOfWork } from '../src/common/infrastructure/unit-of-work';
import {
  AccountType,
  VerificationLevel,
} from '../src/modules/accounts-wallet/domain/enums';
import { AccountEntity } from '../src/modules/accounts-wallet/infrastructure/account-wallet.entity';
import { Role } from '../src/modules/auth/domain/role.enum';
import { CredentialEntity } from '../src/modules/auth/infrastructure/credential.entity';
import { AccountSecurityPort } from '../src/modules/fees-commissions';

describe('Support block/unblock + append-only audit (e2e, real Postgres)', () => {
  let app: INestApplication;
  let uow: UnitOfWork;
  let security: AccountSecurityPort;
  let supportToken: string;
  let supportCredentialId: string;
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
    security = app.get(AccountSecurityPort);

    const phone = nextPhone('20166');
    const passwordHash = await bcrypt.hash('Password1', 12);
    const credential = await uow.run((tx) =>
      tx.getRepository(CredentialEntity).save(
        tx.getRepository(CredentialEntity).create({
          phone,
          passwordHash,
          role: Role.SUPPORT,
          accountId: null,
        }),
      ),
    );
    supportCredentialId = credential.id;

    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ phone, password: 'Password1' })
      .expect(200);
    supportToken = login.body.accessToken as string;
    expect(login.body.user.role).toBe(Role.SUPPORT);
    expect(login.body.user.accountId).toBeNull();
  });

  afterAll(async () => {
    await app?.close();
  });

  async function registerCustomer() {
    const phone = nextPhone('20155');
    const response = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ fullName: 'Support Test Customer', phone, password: 'Password1' })
      .expect(201);
    return {
      token: response.body.accessToken as string,
      accountId: response.body.user.accountId as string,
    };
  }

  async function createAgentAccount() {
    const phone = nextPhone('20177');
    return uow.run((tx) => {
      const accounts = tx.getRepository(AccountEntity);
      return accounts.save(
        accounts.create({
          type: AccountType.AGENT,
          verificationLevel: VerificationLevel.BASIC,
          blocked: false,
          blockedUntil: null,
          fullName: 'Support Test Agent',
          phone,
          email: null,
          shopName: 'Test Shop',
          terminalCode: 'TERM-SUPPORT',
        }),
      );
    });
  }

  const block = (
    token: string,
    accountId: string,
    body: Record<string, unknown>,
  ) =>
    request(app.getHttpServer())
      .post(`/support/accounts/${accountId}/block`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const unblock = (
    token: string,
    accountId: string,
    body: Record<string, unknown> = {},
  ) =>
    request(app.getHttpServer())
      .post(`/support/accounts/${accountId}/unblock`)
      .set('Authorization', `Bearer ${token}`)
      .send(body);

  const readAccount = async (accountId: string) => {
    const rows = await uow.run((tx) =>
      tx.query(
        'SELECT blocked, blocked_until AS "blockedUntil" FROM account WHERE account_id = $1',
        [accountId],
      ),
    );
    return rows[0] as { blocked: boolean; blockedUntil: Date | null };
  };

  const supportAudits = async (accountId: string) => {
    const rows = await uow.run((tx) =>
      tx.query(
        `SELECT audit_log_id AS "auditLogId", actor_id AS "actorId",
                actor_role AS "actorRole", action, reason, reference_id AS "referenceId",
                old_value AS "oldValue", new_value AS "newValue",
                created_at AS "createdAt"
           FROM audit_log
          WHERE entity_type = 'account'
            AND entity_id = $1
            AND action IN ('ACCOUNT_SUPPORT_BLOCKED', 'ACCOUNT_SUPPORT_UNBLOCKED')
          ORDER BY created_at ASC`,
        [accountId],
      ),
    );
    return rows as Array<{
      auditLogId: string;
      actorId: string;
      actorRole: string;
      action: string;
      reason: string | null;
      referenceId: string | null;
      oldValue: { blocked: boolean; blockedUntil: string | null };
      newValue: { blocked: boolean; blockedUntil: string | null };
      createdAt: Date;
    }>;
  };

  it('blocks an account, writes a complete audit entry, and rejects new top-ups', async () => {
    const customer = await registerCustomer();

    const result = await block(supportToken, customer.accountId, {
      reason: '  suspected fraud  ',
      referenceId: ' SUP-1001 ',
    }).expect(201);

    expect(result.body).toMatchObject({
      accountId: customer.accountId,
      blocked: true,
      blockedUntil: null,
      action: 'ACCOUNT_SUPPORT_BLOCKED',
      reason: 'suspected fraud',
      referenceId: 'SUP-1001',
    });
    expect(await readAccount(customer.accountId)).toMatchObject({
      blocked: true,
      blockedUntil: null,
    });

    const audits = await supportAudits(customer.accountId);
    expect(audits).toHaveLength(1);
    expect(audits[0]).toMatchObject({
      actorId: supportCredentialId,
      actorRole: 'SUPPORT',
      action: 'ACCOUNT_SUPPORT_BLOCKED',
      reason: 'suspected fraud',
      referenceId: 'SUP-1001',
      oldValue: { blocked: false, blockedUntil: null },
      newValue: { blocked: true, blockedUntil: null },
    });
    expect(audits[0].createdAt).toEqual(expect.any(Date));

    const rejected = await request(app.getHttpServer())
      .post('/wallet/top-up/card')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({
        amount: '50.00',
        idempotencyKey: `blocked-${customer.accountId}`,
        cardToken: '4242424242424242',
      })
      .expect(422);
    expect(rejected.body.error.code).toBe('ACCOUNT_BLOCKED');
  });

  it('unblocks an account, clearing both manual and temporary blocks', async () => {
    const customer = await registerCustomer();
    const until = new Date(Date.now() + 60 * 60 * 1000);
    await uow.run((tx) =>
      security.blockUntil(customer.accountId, until, 'velocity', tx),
    );
    await block(supportToken, customer.accountId, {
      reason: 'fraud review',
    }).expect(201);

    const result = await unblock(supportToken, customer.accountId, {
      reason: 'case resolved',
      referenceId: 'SUP-2002',
    }).expect(201);

    expect(result.body).toMatchObject({
      accountId: customer.accountId,
      blocked: false,
      blockedUntil: null,
      action: 'ACCOUNT_SUPPORT_UNBLOCKED',
      reason: 'case resolved',
      referenceId: 'SUP-2002',
    });
    expect(await readAccount(customer.accountId)).toMatchObject({
      blocked: false,
      blockedUntil: null,
    });

    const audits = await supportAudits(customer.accountId);
    expect(audits.map((row) => row.action)).toEqual([
      'ACCOUNT_SUPPORT_BLOCKED',
      'ACCOUNT_SUPPORT_UNBLOCKED',
    ]);
    expect(audits[1]).toMatchObject({
      actorId: supportCredentialId,
      actorRole: 'SUPPORT',
      reason: 'case resolved',
      referenceId: 'SUP-2002',
      oldValue: { blocked: true, blockedUntil: until.toISOString() },
      newValue: { blocked: false, blockedUntil: null },
    });

    await request(app.getHttpServer())
      .post('/wallet/top-up/card')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({
        amount: '50.00',
        idempotencyKey: `restored-${customer.accountId}`,
        cardToken: '4242424242424242',
      })
      .expect(201);
  });

  it('audits repeated block calls and rejects editing or deleting audit rows', async () => {
    const customer = await registerCustomer();

    await block(supportToken, customer.accountId, {
      reason: 'first review',
      referenceId: 'SUP-3001',
    }).expect(201);
    await block(supportToken, customer.accountId, {
      reason: 'second review',
      referenceId: 'SUP-3002',
    }).expect(201);

    const audits = await supportAudits(customer.accountId);
    expect(audits).toHaveLength(2);
    expect(audits.map((row) => row.reason)).toEqual([
      'first review',
      'second review',
    ]);

    const auditId = audits[0].auditLogId;
    await expect(
      uow.run((tx) =>
        tx.query('UPDATE audit_log SET reason = $1 WHERE audit_log_id = $2', [
          'edited',
          auditId,
        ]),
      ),
    ).rejects.toThrow(/audit_log is append-only/);
    await expect(
      uow.run((tx) =>
        tx.query('DELETE FROM audit_log WHERE audit_log_id = $1', [auditId]),
      ),
    ).rejects.toThrow(/audit_log is append-only/);
  });

  it('denies non-support callers without changing state or writing an audit row', async () => {
    const customer = await registerCustomer();

    await block(customer.token, customer.accountId, {
      reason: 'self block',
    }).expect(403);
    await unblock(customer.token, customer.accountId, {
      reason: 'self unblock',
    }).expect(403);

    expect(await readAccount(customer.accountId)).toMatchObject({
      blocked: false,
      blockedUntil: null,
    });
    expect(await supportAudits(customer.accountId)).toHaveLength(0);
  });

  it('requires an unauthenticated caller to log in', async () => {
    const customer = await registerCustomer();

    await request(app.getHttpServer())
      .post(`/support/accounts/${customer.accountId}/block`)
      .send({ reason: 'anonymous' })
      .expect(401);
  });

  it('rejects a blank block reason and an unknown account without side effects', async () => {
    const customer = await registerCustomer();

    const blank = await block(supportToken, customer.accountId, {
      reason: '   ',
    }).expect(400);
    expect(blank.body.error.code).toBe('VALIDATION_FAILED');

    const missing = await block(
      supportToken,
      '00000000-0000-4000-8000-000000000000',
      { reason: 'unknown account' },
    ).expect(404);
    expect(missing.body.error.code).toBe('NOT_FOUND');

    expect(await readAccount(customer.accountId)).toMatchObject({
      blocked: false,
    });
    expect(await supportAudits(customer.accountId)).toHaveLength(0);
  });

  it('generates an audit reference when the caller omits one', async () => {
    const customer = await registerCustomer();

    const blocked = await block(supportToken, customer.accountId, {
      reason: 'generated reference',
    }).expect(201);
    expect(blocked.body.referenceId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );

    const unblocked = await unblock(supportToken, customer.accountId).expect(
      201,
    );
    expect(unblocked.body).toMatchObject({
      blocked: false,
      action: 'ACCOUNT_SUPPORT_UNBLOCKED',
    });
    expect(unblocked.body.reason).toBeUndefined();
    expect(unblocked.body.referenceId).toEqual(expect.any(String));
  });

  it('allows Support to block agent accounts as well as customer accounts', async () => {
    const agent = await createAgentAccount();

    const result = await block(supportToken, agent.id, {
      reason: 'agent fraud review',
    }).expect(201);

    expect(result.body.accountId).toBe(agent.id);
    expect(await readAccount(agent.id)).toMatchObject({ blocked: true });
    expect(await supportAudits(agent.id)).toHaveLength(1);
  });
});
