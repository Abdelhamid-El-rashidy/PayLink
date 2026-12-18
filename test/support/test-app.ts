import * as bcrypt from 'bcrypt';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/app.setup';
import { Clock } from '../../src/common/domain/clock';
import { FakeClock } from '../../src/common/testing/fake-clock';
import { UnitOfWork } from '../../src/common/infrastructure/unit-of-work';
import { AccountContactPort } from '../../src/common/ports/account-contact.port';
import {
  PaymentOutcomePort,
  PaymentQueryPort,
} from '../../src/common/ports/payment.ports';
import { PaymentEventPayload } from '../../src/common/events/payment-events';
import { Role } from '../../src/modules/auth/domain/role.enum';
import { CredentialEntity } from '../../src/modules/auth/infrastructure/credential.entity';
import { OutboxRelay, OutboxWriter } from '../../src/modules/outbox';
import {
  FakePaymentOutcome,
  FakePaymentQuery,
  FakePaymentStore,
} from './fake-payments';

export interface TestContext {
  app: INestApplication;
  clock: FakeClock;
  store: FakePaymentStore;
  drainOutbox(): Promise<void>;
  staffToken(role: Role): Promise<string>;
  customer(): Promise<{ token: string; accountId: string }>;
  resetTables(): Promise<void>;
}

const TABLES = [
  'notification',
  'reconciliation_difference',
  'settlement_entry',
  'settlement_file',
  'requery_attempt',
  'biller_callback',
  'biller_request',
  'outbox_event',
];

let sequence = 0;

export async function createTestContext(
  clock = new FakeClock(new Date('2026-12-17T10:00:00Z')),
): Promise<TestContext> {
  const store = new FakePaymentStore(clock);
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(Clock)
    .useValue(clock)
    .overrideProvider(PaymentOutcomePort)
    .useValue(new FakePaymentOutcome(store))
    .overrideProvider(PaymentQueryPort)
    .useValue(new FakePaymentQuery(store))
    .overrideProvider(AccountContactPort)
    .useValue({
      getContact: async (accountId: string) => ({
        accountId,
        phone: '+201000000001',
      }),
    })
    .compile();
  const app = moduleRef.createNestApplication();
  configureApp(app);
  await app.init();

  const uow = app.get(UnitOfWork);
  const outbox = app.get(OutboxWriter);
  const relay = app.get(OutboxRelay);
  const dataSource = app.get(DataSource);

  store.bind((type: string, payload: PaymentEventPayload) =>
    uow.run((tx) =>
      outbox.add({ type, aggregateRef: payload.paymentRef, payload }, tx),
    ),
  );

  async function drainOutbox(): Promise<void> {
    for (let round = 0; round < 12; round += 1) {
      const claimed = await relay.runOnce();
      await relay.whenIdle();
      if (claimed === 0) return;
    }
  }

  async function staffToken(role: Role): Promise<string> {
    sequence += 1;
    const phone = `+2019${Date.now().toString().slice(-7)}${sequence}`;
    await uow.run((tx) =>
      tx.getRepository(CredentialEntity).save(
        tx.getRepository(CredentialEntity).create({
          phone,
          passwordHash: bcrypt.hashSync('Password1', 4),
          role,
          accountId: null,
        }),
      ),
    );
    const login = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ phone, password: 'Password1' })
      .expect(200);
    return login.body.accessToken as string;
  }

  async function customer(): Promise<{ token: string; accountId: string }> {
    sequence += 1;
    const phone = `+2018${Date.now().toString().slice(-7)}${sequence}`;
    const response = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ fullName: 'Integration Customer', phone, password: 'Password1' })
      .expect(201);
    return {
      token: response.body.accessToken as string,
      accountId: response.body.user.accountId as string,
    };
  }

  async function resetTables(): Promise<void> {
    await dataSource.query(`TRUNCATE ${TABLES.join(', ')} CASCADE`);
  }

  return { app, clock, store, drainOutbox, staffToken, customer, resetTables };
}

export function applyEnv(values: Record<string, string>): void {
  Object.assign(process.env, values);
}
