import request from 'supertest';
import { DataSource } from 'typeorm';
import { PaymentEventType } from '../src/common/events/payment-events';
import { InDoubtSweeper } from '../src/modules/biller-workflow/application/in-doubt.sweeper';
import { RequeryService } from '../src/modules/biller-workflow/application/requery.service';
import { NotificationDispatcher } from '../src/modules/notifications';
import {
  signCallback,
  TOPUPNET_SIGNATURE_HEADER,
} from '../src/modules/biller-workflow';
import { MockBillers, startMocks } from './support/mock-billers';
import { applyEnv, createTestContext, TestContext } from './support/test-app';

describe('Biller workflow: dispatch, unknown handling, requery and callbacks', () => {
  let mocks: MockBillers;
  let context: TestContext;
  let dataSource: DataSource;
  const secret = 'test-callback-secret';

  const initiate = async (paymentRef: string) => {
    await context.store.emit(PaymentEventType.INITIATED, paymentRef);
    await context.drainOutbox();
  };

  const seed = (
    paymentRef: string,
    billerCode: string,
    extra: Record<string, string> = {},
  ) =>
    context.store.seed({
      paymentRef,
      billerCode,
      state: 'FUNDS_HELD',
      accountId: '22222222-2222-4222-8222-222222222222',
      ...extra,
    });

  const postCallback = (
    payload: Record<string, unknown>,
    signWith = secret,
  ) => {
    const body = JSON.stringify(payload);
    return request(context.app.getHttpServer())
      .post('/callbacks/topupnet')
      .set('Content-Type', 'application/json')
      .set(TOPUPNET_SIGNATURE_HEADER, signCallback(signWith, body))
      .send(body);
  };

  beforeAll(async () => {
    mocks = await startMocks();
    applyEnv({
      ...mocks.env,
      BILLER_TIMEOUT_MS: '400',
      NOTIFICATION_RETRY_DELAYS_SECONDS: '1,1,1',
    });
    context = await createTestContext();
    dataSource = context.app.get(DataSource);
  });

  afterAll(async () => {
    await context?.app.close();
    await mocks?.stop();
  });

  beforeEach(async () => {
    await mocks.control('/control/reset');
    await context.resetTables();
  });

  it('completes a payment the biller confirms and notifies the customer', async () => {
    seed('PL-OK-1', 'electroco');
    await initiate('PL-OK-1');

    expect(context.store.get('PL-OK-1')?.state).toBe('COMPLETED');
    const notifications = await dataSource.query(
      `SELECT channel, subject FROM notification WHERE payment_ref = 'PL-OK-1' ORDER BY channel`,
    );
    expect(notifications).toEqual([
      { channel: 'PUSH', subject: 'Payment completed' },
      { channel: 'SMS', subject: 'Payment completed' },
    ]);
  });

  it('sends the bill amount and not the total to the biller', async () => {
    seed('PL-AMT-1', 'electroco', { billAmount: '120.00', serviceFee: '2.50' });
    await initiate('PL-AMT-1');
    const received = await mocks.received('electroco');
    expect(received).toMatchObject([
      { reference: 'PL-AMT-1', amount: '120.00' },
    ]);
  });

  it('is safe against duplicate delivery of the same event (at-least-once)', async () => {
    seed('PL-DUP-1', 'electroco');
    await context.store.emit(PaymentEventType.INITIATED, 'PL-DUP-1');
    await context.store.emit(PaymentEventType.INITIATED, 'PL-DUP-1');
    await context.drainOutbox();

    expect(await mocks.received('electroco')).toHaveLength(1);
    expect(context.store.get('PL-DUP-1')?.state).toBe('COMPLETED');
  });

  describe('hard case 2: ElectroCo answers after the timeout', () => {
    it('moves the payment to Unknown, keeps it unrefunded and tells the customer it is processing', async () => {
      await mocks.control('/control/electroco/mode', {
        mode: 'delay',
        delayMs: 1500,
      });
      seed('PL-HC2', 'electroco');
      await initiate('PL-HC2');

      expect(context.store.get('PL-HC2')?.state).toBe('UNKNOWN');
      expect(context.store.reasonFor('PL-HC2')).toBeUndefined();
      const bodies = await dataSource.query(
        `SELECT body FROM notification WHERE payment_ref = 'PL-HC2' AND channel = 'SMS'`,
      );
      expect(bodies[0].body).toContain('still being processed');
    });

    it('schedules three requeries at 1, 5 and 15 minutes and resolves the payment on the first one', async () => {
      await mocks.control('/control/electroco/mode', {
        mode: 'delay',
        delayMs: 1500,
      });
      seed('PL-HC2-REQ', 'electroco');
      await initiate('PL-HC2-REQ');
      await mocks.control('/control/electroco/mode', { mode: 'normal' });

      const scheduled = await dataSource.query(
        `SELECT attempt_no, scheduled_at FROM requery_attempt WHERE payment_ref = 'PL-HC2-REQ' ORDER BY attempt_no`,
      );
      const minutes = scheduled.map(
        (row: { scheduled_at: Date }) =>
          (new Date(row.scheduled_at).getTime() -
            context.clock.now().getTime()) /
          60000,
      );
      expect(minutes).toEqual([1, 5, 15]);

      const requery = context.app.get(RequeryService);
      expect(await requery.runDueAttempts()).toBe(0);

      context.clock.advance(61 * 1000);
      expect(await requery.runDueAttempts()).toBe(1);
      expect(context.store.get('PL-HC2-REQ')?.state).toBe('COMPLETED');

      context.clock.advance(20 * 60 * 1000);
      expect(await requery.runDueAttempts()).toBe(2);
      const outcomes = await dataSource.query(
        `SELECT attempt_no, status, outcome FROM requery_attempt WHERE payment_ref = 'PL-HC2-REQ' ORDER BY attempt_no`,
      );
      expect(outcomes).toEqual([
        { attempt_no: 1, status: 'DONE', outcome: 'COMPLETED' },
        { attempt_no: 2, status: 'SKIPPED', outcome: 'COMPLETED' },
        { attempt_no: 3, status: 'SKIPPED', outcome: 'COMPLETED' },
      ]);
    });

    it('keeps a payment Unknown when every requery is inconclusive and never refunds it by itself', async () => {
      await mocks.control('/control/electroco/mode', { mode: 'down' });
      seed('PL-HC2-WAIT', 'electroco');
      await initiate('PL-HC2-WAIT');
      expect(context.store.get('PL-HC2-WAIT')?.state).toBe('UNKNOWN');

      const requery = context.app.get(RequeryService);
      for (const minutes of [2, 6, 16]) {
        context.clock.advance(minutes * 60 * 1000);
        await requery.runDueAttempts();
      }
      expect(context.store.get('PL-HC2-WAIT')?.state).toBe('UNKNOWN');
      const attempts = await dataSource.query(
        `SELECT status, outcome FROM requery_attempt WHERE payment_ref = 'PL-HC2-WAIT' ORDER BY attempt_no`,
      );
      expect(attempts).toEqual([
        { status: 'DONE', outcome: 'INCONCLUSIVE' },
        { status: 'DONE', outcome: 'INCONCLUSIVE' },
        { status: 'DONE', outcome: 'INCONCLUSIVE' },
      ]);
    });

    it('fails and refunds an Unknown payment once a requery proves the biller refused it', async () => {
      seed('PL-HC2-REF', 'topupnet', {
        subscriberRef: '01012345678',
        billAmount: '50.00',
      });
      await initiate('PL-HC2-REF');
      context.clock.advance(20 * 60 * 1000);
      await context.app.get(InDoubtSweeper).runOnce();
      await context.drainOutbox();
      expect(context.store.get('PL-HC2-REF')?.state).toBe('UNKNOWN');

      await mocks.control('/control/topupnet/callback', {
        reference: 'PL-HC2-REF',
        status: 'failed',
        times: 0,
      });
      context.clock.advance(61 * 1000);
      await context.app.get(RequeryService).runDueAttempts();

      expect(context.store.get('PL-HC2-REF')?.state).toBe('REFUNDED');
      expect(context.store.reasonFor('PL-HC2-REF')).toBe(
        'The mobile top-up did not go through',
      );
    });
  });

  describe('hard case 3: AquaCo refuses with an error code', () => {
    it('fails the payment, releases the hold and sends an SMS with a clear reason', async () => {
      await mocks.control('/control/aquaco/mode', {
        mode: 'refuse',
        code: 'AQ-301',
      });
      seed('PL-HC3', 'aquaco', { subscriberRef: '778899' });
      await initiate('PL-HC3');

      expect(context.store.get('PL-HC3')?.state).toBe('REFUNDED');
      const sms = await dataSource.query(
        `SELECT body FROM notification WHERE payment_ref = 'PL-HC3' AND channel = 'SMS'`,
      );
      expect(sms).toHaveLength(1);
      expect(sms[0].body).toContain('The water account is suspended');
      expect(sms[0].body).toContain('released');

      await context.app.get(NotificationDispatcher).runOnce();
      const states = await dataSource.query(
        `SELECT DISTINCT state FROM notification WHERE payment_ref = 'PL-HC3'`,
      );
      expect(states).toEqual([{ state: 'DELIVERED' }]);
    });

    it('sends exactly one failure notice per channel even though a refund event follows', async () => {
      await mocks.control('/control/aquaco/mode', {
        mode: 'refuse',
        code: 'AQ-301',
      });
      seed('PL-HC3-ONE', 'aquaco');
      await initiate('PL-HC3-ONE');
      const rows = await dataSource.query(
        `SELECT event_type FROM notification WHERE payment_ref = 'PL-HC3-ONE'`,
      );
      expect(rows).toHaveLength(2);
      expect(
        rows.every(
          (row: { event_type: string }) => row.event_type === 'payment.failed',
        ),
      ).toBe(true);
    });
  });

  describe('hard case 6: TopUpNet calls the callback twice with success', () => {
    it('keeps the payment waiting after the accepted reply', async () => {
      seed('PL-TN-WAIT', 'topupnet', {
        subscriberRef: '01012345678',
        billAmount: '50.00',
      });
      await initiate('PL-TN-WAIT');
      expect(context.store.get('PL-TN-WAIT')?.state).toBe('SENT_TO_BILLER');
    });

    it('completes once, ignores and logs the duplicate', async () => {
      seed('PL-HC6', 'topupnet', {
        subscriberRef: '01012345678',
        billAmount: '50.00',
      });
      await initiate('PL-HC6');

      const first = await postCallback({
        reference: 'PL-HC6',
        status: 'success',
      }).expect(200);
      const second = await postCallback({
        reference: 'PL-HC6',
        status: 'success',
      }).expect(200);
      await context.drainOutbox();

      expect(first.body).toEqual({ received: true, resolution: 'APPLIED' });
      expect(second.body).toEqual({ received: true, resolution: 'DUPLICATE' });
      expect(context.store.get('PL-HC6')?.state).toBe('COMPLETED');
      const completed = await dataSource.query(
        `SELECT count(*)::int AS total FROM outbox_event WHERE event_type = 'payment.completed' AND aggregate_ref = 'PL-HC6'`,
      );
      expect(completed[0].total).toBe(1);
      const rows = await dataSource.query(
        `SELECT is_duplicate, resolution FROM biller_callback WHERE external_ref = 'PL-HC6' ORDER BY received_at`,
      );
      expect(rows).toEqual([
        { is_duplicate: false, resolution: 'APPLIED' },
        { is_duplicate: true, resolution: 'DUPLICATE' },
      ]);
    });

    it('fails and refunds the payment when TopUpNet reports failure', async () => {
      seed('PL-TN-FAIL', 'topupnet', {
        subscriberRef: '01012345678',
        billAmount: '50.00',
      });
      await initiate('PL-TN-FAIL');
      await postCallback({
        reference: 'PL-TN-FAIL',
        status: 'failed',
        reason: 'Operator rejected the top-up',
      }).expect(200);
      expect(context.store.get('PL-TN-FAIL')?.state).toBe('REFUNDED');
      expect(context.store.reasonFor('PL-TN-FAIL')).toBe(
        'Operator rejected the top-up',
      );
    });

    it('logs a callback for an unknown reference and takes no action', async () => {
      const response = await postCallback({
        reference: 'PL-GHOST',
        status: 'success',
      }).expect(200);
      expect(response.body.resolution).toBe('UNKNOWN_REFERENCE');
    });

    it('rejects a callback with a wrong signature', async () => {
      seed('PL-TN-SIG', 'topupnet', {
        subscriberRef: '01012345678',
        billAmount: '50.00',
      });
      await initiate('PL-TN-SIG');
      await postCallback(
        { reference: 'PL-TN-SIG', status: 'success' },
        'not-the-secret',
      ).expect(401);
      expect(context.store.get('PL-TN-SIG')?.state).toBe('SENT_TO_BILLER');
    });

    it('rejects a callback without a signature', async () => {
      await request(context.app.getHttpServer())
        .post('/callbacks/topupnet')
        .send({ reference: 'PL-X', status: 'success' })
        .expect(401);
    });

    it('rejects a malformed callback body', async () => {
      await postCallback({ reference: 'PL-X', status: 'maybe' }).expect(400);
    });
  });

  describe('in-doubt sweeper', () => {
    it('moves payments that never received an outcome to Unknown and leaves fresh ones alone', async () => {
      const now = context.clock.now();
      context.store.seed({
        paymentRef: 'PL-STALE',
        billerCode: 'electroco',
        state: 'SENT_TO_BILLER',
        sentToBillerAt: new Date(now.getTime() - 5 * 60 * 1000),
      });
      context.store.seed({
        paymentRef: 'PL-FRESH',
        billerCode: 'electroco',
        state: 'SENT_TO_BILLER',
        sentToBillerAt: new Date(now.getTime() - 2 * 1000),
      });
      context.store.seed({
        paymentRef: 'PL-TN-LATE',
        billerCode: 'topupnet',
        state: 'SENT_TO_BILLER',
        sentToBillerAt: new Date(now.getTime() - 5 * 60 * 1000),
      });

      const moved = await context.app.get(InDoubtSweeper).runOnce();
      await context.drainOutbox();

      expect(moved).toBe(1);
      expect(context.store.get('PL-STALE')?.state).toBe('UNKNOWN');
      expect(context.store.get('PL-FRESH')?.state).toBe('SENT_TO_BILLER');
      expect(context.store.get('PL-TN-LATE')?.state).toBe('SENT_TO_BILLER');
      const attempts = await dataSource.query(
        `SELECT count(*)::int AS total FROM requery_attempt WHERE payment_ref = 'PL-STALE'`,
      );
      expect(attempts[0].total).toBe(3);
    });

    it('moves an asynchronous payment after its callback deadline passes', async () => {
      const now = context.clock.now();
      context.store.seed({
        paymentRef: 'PL-TN-OLD',
        billerCode: 'topupnet',
        state: 'SENT_TO_BILLER',
        sentToBillerAt: new Date(now.getTime() - 20 * 60 * 1000),
      });
      expect(await context.app.get(InDoubtSweeper).runOnce()).toBe(1);
      expect(context.store.get('PL-TN-OLD')?.state).toBe('UNKNOWN');
    });
  });

  it('fails a payment immediately when its biller is not integrated and releases the hold', async () => {
    seed('PL-NETCO', 'netco');
    await initiate('PL-NETCO');
    expect(context.store.get('PL-NETCO')?.state).toBe('REFUNDED');
    expect(context.store.reasonFor('PL-NETCO')).toContain('not available');
  });
});
