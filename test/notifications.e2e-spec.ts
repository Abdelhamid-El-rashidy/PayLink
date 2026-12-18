import request from 'supertest';
import { DataSource } from 'typeorm';
import { PaymentEventType } from '../src/common/events/payment-events';
import { Role } from '../src/modules/auth/domain/role.enum';
import { NotificationDispatcher } from '../src/modules/notifications';
import { applyEnv, createTestContext, TestContext } from './support/test-app';

describe('Notifications: retry, undelivered tracking and APIs', () => {
  let context: TestContext;
  let dataSource: DataSource;
  let dispatcher: NotificationDispatcher;

  const states = async (paymentRef: string) =>
    dataSource.query(
      `SELECT channel, state, retry_count FROM notification WHERE payment_ref = $1 ORDER BY channel`,
      [paymentRef],
    );

  beforeAll(async () => {
    applyEnv({
      NOTIFICATION_FAILING_CHANNELS: 'SMS',
      NOTIFICATION_RETRY_DELAYS_SECONDS: '1,1,1',
    });
    context = await createTestContext();
    dataSource = context.app.get(DataSource);
    dispatcher = context.app.get(NotificationDispatcher);
  });

  afterAll(async () => {
    delete process.env.NOTIFICATION_FAILING_CHANNELS;
    delete process.env.NOTIFICATION_RETRY_DELAYS_SECONDS;
    await context?.app.close();
  });

  beforeEach(async () => {
    await context.resetTables();
  });

  describe('hard case 5: the SMS provider is down when a payment completes', () => {
    it('still completes the payment, retries the SMS three times and marks it undelivered', async () => {
      context.store.seed({
        paymentRef: 'PL-HC5',
        billerCode: 'electroco',
        state: 'SENT_TO_BILLER',
      });
      await context.store.emit(PaymentEventType.COMPLETED, 'PL-HC5');
      await context.drainOutbox();

      await dispatcher.runOnce();
      expect(await states('PL-HC5')).toEqual([
        { channel: 'PUSH', state: 'DELIVERED', retry_count: 0 },
        { channel: 'SMS', state: 'PENDING', retry_count: 1 },
      ]);

      for (let retry = 0; retry < 3; retry += 1) {
        context.clock.advance(1500);
        await dispatcher.runOnce();
      }
      expect(await states('PL-HC5')).toEqual([
        { channel: 'PUSH', state: 'DELIVERED', retry_count: 0 },
        { channel: 'SMS', state: 'UNDELIVERED', retry_count: 3 },
      ]);
      expect(context.store.get('PL-HC5')?.state).toBe('SENT_TO_BILLER');

      context.clock.advance(60 * 1000);
      expect(await dispatcher.runOnce()).toBe(0);
    });
  });

  it('does not create duplicate notifications when the same event is delivered twice', async () => {
    context.store.seed({
      paymentRef: 'PL-NDUP',
      billerCode: 'electroco',
      state: 'COMPLETED',
    });
    await context.store.emit(PaymentEventType.COMPLETED, 'PL-NDUP');
    await context.store.emit(PaymentEventType.COMPLETED, 'PL-NDUP');
    await context.drainOutbox();
    expect(await states('PL-NDUP')).toHaveLength(2);
  });

  it('does not notify for an automatic refund but does for a manual one', async () => {
    context.store.seed({
      paymentRef: 'PL-REFUND',
      billerCode: 'electroco',
      state: 'REFUNDED',
    });
    await context.store.emit(PaymentEventType.REFUNDED, 'PL-REFUND', {
      refundKind: 'AUTOMATIC',
    });
    await context.drainOutbox();
    expect(await states('PL-REFUND')).toHaveLength(0);

    await context.store.emit(PaymentEventType.REFUNDED, 'PL-REFUND', {
      refundKind: 'MANUAL',
    });
    await context.drainOutbox();
    expect(await states('PL-REFUND')).toHaveLength(2);
  });

  describe('APIs', () => {
    it('lets a customer list only their own notifications with pagination', async () => {
      const owner = await context.customer();
      const other = await context.customer();
      context.store.seed({
        paymentRef: 'PL-API-1',
        billerCode: 'electroco',
        state: 'COMPLETED',
        accountId: owner.accountId,
      });
      context.store.seed({
        paymentRef: 'PL-API-2',
        billerCode: 'electroco',
        state: 'COMPLETED',
        accountId: other.accountId,
      });
      await context.store.emit(PaymentEventType.COMPLETED, 'PL-API-1');
      await context.store.emit(PaymentEventType.COMPLETED, 'PL-API-2');
      await context.drainOutbox();

      const page = await request(context.app.getHttpServer())
        .get('/notifications/me?page=1&pageSize=1')
        .set('Authorization', `Bearer ${owner.token}`)
        .expect(200);
      expect(page.body.total).toBe(2);
      expect(page.body.items).toHaveLength(1);
      expect(page.body.items[0].paymentRef).toBe('PL-API-1');
    });

    it('requires authentication and the right role', async () => {
      await request(context.app.getHttpServer())
        .get('/notifications/me')
        .expect(401);
      const customer = await context.customer();
      await request(context.app.getHttpServer())
        .get('/notifications?paymentRef=PL-X')
        .set('Authorization', `Bearer ${customer.token}`)
        .expect(403);
      await request(context.app.getHttpServer())
        .post('/notifications/00000000-0000-4000-8000-000000000000/resend')
        .set('Authorization', `Bearer ${customer.token}`)
        .expect(403);
    });

    it('lets support find notifications by payment reference and resend an undelivered one with an audit entry', async () => {
      context.store.seed({
        paymentRef: 'PL-SUP',
        billerCode: 'electroco',
        state: 'COMPLETED',
      });
      await context.store.emit(PaymentEventType.COMPLETED, 'PL-SUP');
      await context.drainOutbox();
      await dispatcher.runOnce();
      for (let retry = 0; retry < 3; retry += 1) {
        context.clock.advance(1500);
        await dispatcher.runOnce();
      }
      const support = await context.staffToken(Role.SUPPORT);

      const found = await request(context.app.getHttpServer())
        .get('/notifications?paymentRef=PL-SUP')
        .set('Authorization', `Bearer ${support}`)
        .expect(200);
      expect(found.body).toHaveLength(2);
      const undelivered = found.body.find(
        (item: { state: string }) => item.state === 'UNDELIVERED',
      );
      const delivered = found.body.find(
        (item: { state: string }) => item.state === 'DELIVERED',
      );

      await request(context.app.getHttpServer())
        .post(`/notifications/${delivered.id}/resend`)
        .set('Authorization', `Bearer ${support}`)
        .expect(409);
      const resent = await request(context.app.getHttpServer())
        .post(`/notifications/${undelivered.id}/resend`)
        .set('Authorization', `Bearer ${support}`)
        .expect(201);
      expect(resent.body.state).toBe('PENDING');
      expect(resent.body.retryCount).toBe(0);

      const audit = await dataSource.query(
        `SELECT count(*)::int AS total FROM audit_log WHERE action = 'NOTIFICATION_RESEND' AND entity_id = $1`,
        [undelivered.id],
      );
      expect(audit[0].total).toBe(1);
    });
  });
});
