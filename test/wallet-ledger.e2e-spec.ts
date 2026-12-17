import * as bcrypt from 'bcrypt';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { UnitOfWork } from '../src/common/infrastructure/unit-of-work';
import { Role } from '../src/modules/auth/domain/role.enum';
import { CredentialEntity } from '../src/modules/auth/infrastructure/credential.entity';
import {
  AccountType,
  VerificationLevel,
} from '../src/modules/accounts-wallet/domain/enums';
import {
  AccountEntity,
  WalletEntity,
} from '../src/modules/accounts-wallet/infrastructure/account-wallet.entity';

describe('Wallet + ledger (e2e, real Postgres)', () => {
  let app: INestApplication;
  let uow: UnitOfWork;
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
  });

  afterAll(async () => {
    await app?.close();
  });

  async function registerCustomer() {
    const phone = nextPhone('20155');
    const response = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ fullName: 'Wallet Customer', phone, password: 'Password1' })
      .expect(201);
    return {
      token: response.body.accessToken as string,
      accountId: response.body.user.accountId as string,
      walletId: response.body.wallet.id as string,
    };
  }

  async function registerAgent() {
    const phone = nextPhone('20177');
    const passwordHash = await bcrypt.hash('Password1', 12);
    const accountId = await uow.run(async (tx) => {
      const accounts = tx.getRepository(AccountEntity);
      const account = await accounts.save(
        accounts.create({
          type: AccountType.AGENT,
          verificationLevel: VerificationLevel.BASIC,
          blocked: false,
          blockedUntil: null,
          fullName: 'Test Agent',
          phone,
          email: null,
          shopName: 'Test Shop',
          terminalCode: 'TERM-1',
        }),
      );
      const wallets = tx.getRepository(WalletEntity);
      await wallets.save(
        wallets.create({ accountId: account.id, currency: 'EGP' }),
      );
      const credentials = tx.getRepository(CredentialEntity);
      await credentials.save(
        credentials.create({
          phone,
          passwordHash,
          role: Role.AGENT,
          accountId: account.id,
        }),
      );
      return account.id;
    });
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ phone, password: 'Password1' })
      .expect(200);
    return { token: login.body.accessToken as string, accountId };
  }

  const balance = async (token: string) =>
    request(app.getHttpServer())
      .get('/wallet')
      .set('Authorization', `Bearer ${token}`)
      .expect(200);

  const topUpCard = (
    token: string,
    amount: string,
    idempotencyKey: string,
    cardToken = '4242424242424242',
  ) =>
    request(app.getHttpServer())
      .post('/wallet/top-up/card')
      .set('Authorization', `Bearer ${token}`)
      .send({ amount, idempotencyKey, cardToken });

  const ledgerAndAuditCounts = async (walletId: string) => {
    const rows = await uow.run((tx) =>
      tx.query(
        `SELECT
           (SELECT count(*)::int FROM ledger_entry WHERE wallet_id = $1) AS entries,
           (SELECT count(*)::int FROM audit_log
              WHERE entity_type = 'ledger_entry'
                AND reference_id IN (
                  SELECT reference_id FROM ledger_entry WHERE wallet_id = $1
                )) AS audits`,
        [walletId],
      ),
    );
    return rows[0] as { entries: number; audits: number };
  };

  it('starts with zero derived balances and no history', async () => {
    const customer = await registerCustomer();

    const wallet = await balance(customer.token);
    expect(wallet.body).toMatchObject({
      accountId: customer.accountId,
      walletId: customer.walletId,
      currency: 'EGP',
      availableBalance: '0.00',
      heldBalance: '0.00',
    });

    const history = await request(app.getHttpServer())
      .get('/wallet/history')
      .set('Authorization', `Bearer ${customer.token}`)
      .expect(200);
    expect(history.body).toMatchObject({
      items: [],
      total: 0,
      page: 1,
      pageSize: 20,
      totalPages: 0,
      hasNext: false,
    });
    expect(await ledgerAndAuditCounts(customer.walletId)).toEqual({
      entries: 0,
      audits: 0,
    });
  });

  it('credits an accepted card once and audits the ledger entry 1:1', async () => {
    const customer = await registerCustomer();

    const first = await topUpCard(
      customer.token,
      '500.00',
      'card-key-1',
    ).expect(201);
    expect(first.body).toMatchObject({
      accountId: customer.accountId,
      channel: 'CARD',
      amount: '500.00',
      status: 'COMPLETED',
      availableBalance: '500.00',
      heldBalance: '0.00',
    });
    expect(first.body.ledgerEntryId).toEqual(expect.any(String));

    const wallet = await balance(customer.token);
    expect(wallet.body.availableBalance).toBe('500.00');
    expect(await ledgerAndAuditCounts(customer.walletId)).toEqual({
      entries: 1,
      audits: 1,
    });
  });

  it('replays the same key and payload without a second ledger entry', async () => {
    const customer = await registerCustomer();

    const first = await topUpCard(
      customer.token,
      '500.00',
      'replay-key',
    ).expect(201);
    const second = await topUpCard(
      customer.token,
      '500.00',
      'replay-key',
    ).expect(201);

    expect(second.body).toEqual(first.body);
    expect(await ledgerAndAuditCounts(customer.walletId)).toEqual({
      entries: 1,
      audits: 1,
    });
  });

  it('creates one ledger entry when the same key arrives concurrently', async () => {
    const customer = await registerCustomer();

    const [first, second] = await Promise.all([
      topUpCard(customer.token, '500.00', 'concurrent-key'),
      topUpCard(customer.token, '500.00', 'concurrent-key'),
    ]);

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body).toEqual(first.body);
    expect(await ledgerAndAuditCounts(customer.walletId)).toEqual({
      entries: 1,
      audits: 1,
    });
  });

  it('refuses the same key with a different amount', async () => {
    const customer = await registerCustomer();
    await topUpCard(customer.token, '500.00', 'conflict-key').expect(201);

    const conflict = await topUpCard(
      customer.token,
      '600.00',
      'conflict-key',
    ).expect(409);

    expect(conflict.body.error.code).toBe('IDEMPOTENCY_CONFLICT');
    expect((await balance(customer.token)).body.availableBalance).toBe(
      '500.00',
    );
    expect(await ledgerAndAuditCounts(customer.walletId)).toEqual({
      entries: 1,
      audits: 1,
    });
  });

  it('keeps a declined card out of the ledger and replays the decline', async () => {
    const customer = await registerCustomer();
    const declinedToken = '4000000000000002';

    const first = await topUpCard(
      customer.token,
      '500.00',
      'decline-key',
      declinedToken,
    ).expect(422);
    expect(first.body.error).toMatchObject({
      code: 'CARD_DECLINED',
      details: { reason: 'CARD_DECLINED' },
    });

    const retry = await topUpCard(
      customer.token,
      '500.00',
      'decline-key',
      declinedToken,
    ).expect(422);
    expect(retry.body.error.code).toBe('CARD_DECLINED');

    expect((await balance(customer.token)).body.availableBalance).toBe('0.00');
    expect(await ledgerAndAuditCounts(customer.walletId)).toEqual({
      entries: 0,
      audits: 0,
    });
  });

  it('enforces the single top-up range and the Cairo-day limit', async () => {
    const customer = await registerCustomer();

    const tooSmall = await topUpCard(
      customer.token,
      '4.99',
      'range-key',
    ).expect(422);
    expect(tooSmall.body.error.code).toBe('AMOUNT_OUT_OF_RANGE');

    await topUpCard(customer.token, '4800.00', 'limit-key-1').expect(201);
    const overLimit = await topUpCard(
      customer.token,
      '300.00',
      'limit-key-2',
    ).expect(422);
    expect(overLimit.body.error.code).toBe('DAILY_LIMIT_EXCEEDED');
    expect((await balance(customer.token)).body.availableBalance).toBe(
      '4800.00',
    );
  });

  it('does not let two different keys both exceed the daily limit', async () => {
    const customer = await registerCustomer();
    await topUpCard(customer.token, '4800.00', 'race-limit-base').expect(201);

    const results = await Promise.all([
      topUpCard(customer.token, '150.00', 'race-limit-a'),
      topUpCard(customer.token, '150.00', 'race-limit-b'),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual([201, 422]);
    expect(results.find((r) => r.status === 422).body.error.code).toBe(
      'DAILY_LIMIT_EXCEEDED',
    );
    expect((await balance(customer.token)).body.availableBalance).toBe(
      '4950.00',
    );
    expect(await ledgerAndAuditCounts(customer.walletId)).toEqual({
      entries: 2,
      audits: 2,
    });
  });

  it('paginates newest-first history with derived statuses', async () => {
    const customer = await registerCustomer();
    for (const [index, amount] of ['500.00', '600.00', '700.00'].entries()) {
      await topUpCard(customer.token, amount, `history-key-${index}`).expect(
        201,
      );
    }

    const firstPage = await request(app.getHttpServer())
      .get('/wallet/history?page=1&pageSize=2')
      .set('Authorization', `Bearer ${customer.token}`)
      .expect(200);
    expect(firstPage.body).toMatchObject({
      total: 3,
      page: 1,
      pageSize: 2,
      totalPages: 2,
      hasNext: true,
    });
    expect(firstPage.body.items).toHaveLength(2);
    expect(firstPage.body.items[0]).toMatchObject({
      type: 'TOP_UP',
      amount: expect.any(String),
      status: 'COMPLETED',
    });

    const secondPage = await request(app.getHttpServer())
      .get('/wallet/history?page=2&pageSize=2')
      .set('Authorization', `Bearer ${customer.token}`)
      .expect(200);
    expect(secondPage.body.items).toHaveLength(1);
    expect(secondPage.body.hasNext).toBe(false);

    const invalid = await request(app.getHttpServer())
      .get('/wallet/history?page=0')
      .set('Authorization', `Bearer ${customer.token}`)
      .expect(400);
    expect(invalid.body.error.code).toBe('INVALID_PAGINATION');
  });

  it('lets an agent top up a customer in cash and links the agent', async () => {
    const customer = await registerCustomer();
    const agent = await registerAgent();

    const result = await request(app.getHttpServer())
      .post('/wallet/top-up/cash')
      .set('Authorization', `Bearer ${agent.token}`)
      .send({
        customerAccountId: customer.accountId,
        amount: '500.00',
        idempotencyKey: 'cash-key-1',
      })
      .expect(201);

    expect(result.body).toMatchObject({
      channel: 'AGENT_CASH',
      agentAccountId: agent.accountId,
      amount: '500.00',
      status: 'COMPLETED',
      availableBalance: '500.00',
    });
    const rows = await uow.run((tx) =>
      tx.query(
        'SELECT channel, agent_account_id, ledger_entry_id FROM top_up WHERE top_up_id = $1',
        [result.body.topUpId],
      ),
    );
    expect(rows[0]).toMatchObject({
      channel: 'AGENT_CASH',
      agent_account_id: agent.accountId,
    });
    expect(rows[0].ledger_entry_id).toEqual(expect.any(String));
    expect(await ledgerAndAuditCounts(customer.walletId)).toEqual({
      entries: 1,
      audits: 1,
    });
  });

  it('enforces roles on the top-up endpoints', async () => {
    const customer = await registerCustomer();

    await request(app.getHttpServer())
      .post('/wallet/top-up/cash')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({
        customerAccountId: customer.accountId,
        amount: '500.00',
        idempotencyKey: 'role-key-1',
      })
      .expect(403);

    const blankKey = await topUpCard(customer.token, '500.00', '   ').expect(
      400,
    );
    expect(blankKey.body.error.code).toBe('INVALID_IDEMPOTENCY_KEY');

    await request(app.getHttpServer()).get('/wallet').expect(401);
  });

  it('refuses to update or delete a ledger entry (append-only trigger)', async () => {
    const customer = await registerCustomer();
    await topUpCard(customer.token, '500.00', 'immutable-key').expect(201);

    await expect(
      uow.run((tx) =>
        tx.query('UPDATE ledger_entry SET amount = 1.00 WHERE wallet_id = $1', [
          customer.walletId,
        ]),
      ),
    ).rejects.toThrow(/append-only/);
    await expect(
      uow.run((tx) =>
        tx.query('DELETE FROM ledger_entry WHERE wallet_id = $1', [
          customer.walletId,
        ]),
      ),
    ).rejects.toThrow(/append-only/);

    expect((await balance(customer.token)).body.availableBalance).toBe(
      '500.00',
    );
  });
});
