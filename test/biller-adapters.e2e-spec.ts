import { DataSource } from 'typeorm';
import { Money } from '../src/common/domain/money';
import {
  BillerGateway,
  BillerUnavailableError,
} from '../src/modules/biller-integration';
import { applyEnv, createTestContext, TestContext } from './support/test-app';
import { MockBillers, startMocks } from './support/mock-billers';

describe('Biller adapters against the mock billers', () => {
  let mocks: MockBillers;
  let context: TestContext;
  let gateway: BillerGateway;

  const pay = (
    billerCode: string,
    paymentRef: string,
    subscriberRef: string,
    amount = '350.00',
  ) =>
    gateway.pay(billerCode, {
      paymentRef,
      subscriberRef,
      amount: Money.of(amount),
    });

  beforeAll(async () => {
    mocks = await startMocks();
    applyEnv({ ...mocks.env, BILLER_TIMEOUT_MS: '400' });
    context = await createTestContext();
    gateway = context.app.get(BillerGateway);
  });

  afterAll(async () => {
    await context?.app.close();
    await mocks?.stop();
  });

  beforeEach(async () => {
    await mocks.control('/control/reset');
    await context.resetTables();
  });

  describe('ElectroCo', () => {
    it('returns the bill amount for a known meter', async () => {
      const result = await gateway.inquire('electroco', {
        subscriberRef: '123456',
      });
      expect(result).toMatchObject({ found: true });
      if (result.found) expect(result.amountDue.toString()).toBe('350.00');
    });

    it('reports an unknown meter as not found', async () => {
      const result = await gateway.inquire('electroco', {
        subscriberRef: '000111',
      });
      expect(result).toEqual({ found: false, reason: 'NOT_FOUND' });
    });

    it('confirms a payment and treats a repeated reference as the same payment', async () => {
      const first = await pay('electroco', 'PL-EC-1', '123456');
      const second = await pay('electroco', 'PL-EC-1', '123456');
      expect(first).toMatchObject({ outcome: 'CONFIRMED' });
      expect(second).toMatchObject({ outcome: 'CONFIRMED' });
      expect(await mocks.received('electroco')).toHaveLength(1);
    });

    it('maps a refusal to REFUSED with the biller reason', async () => {
      await mocks.control('/control/electroco/mode', {
        mode: 'refuse',
        code: 'METER_SUSPENDED',
        message: 'The meter is suspended',
      });
      const result = await pay('electroco', 'PL-EC-2', '123456');
      expect(result).toEqual({
        outcome: 'REFUSED',
        reasonCode: 'METER_SUSPENDED',
        reasonMessage: 'The meter is suspended',
      });
    });

    it('answers a status query for a paid and for an unknown reference', async () => {
      await pay('electroco', 'PL-EC-3', '123456');
      expect(await gateway.queryStatus('electroco', 'PL-EC-3')).toMatchObject({
        outcome: 'CONFIRMED',
      });
      expect(await gateway.queryStatus('electroco', 'PL-NEVER')).toEqual({
        outcome: 'UNKNOWN',
        cause: 'NOT_FOUND_AT_BILLER',
      });
    });

    it('parses the settlement file', async () => {
      await pay('electroco', 'PL-EC-4', '123456');
      const records = await gateway.fetchSettlement('electroco', '2026-12-17');
      expect(records).toHaveLength(1);
      expect(records[0].paymentRef).toBe('PL-EC-4');
      expect(records[0].amount.toString()).toBe('350.00');
    });
  });

  describe('AquaCo', () => {
    it('returns the bill amount through the SOAP envelope', async () => {
      const result = await gateway.inquire('aquaco', {
        subscriberRef: '778899',
      });
      expect(result).toMatchObject({ found: true });
      if (result.found) expect(result.amountDue.toString()).toBe('350.00');
    });

    it('reports an unknown account as not found', async () => {
      expect(
        await gateway.inquire('aquaco', { subscriberRef: '000999' }),
      ).toEqual({ found: false, reason: 'NOT_FOUND' });
    });

    it('confirms a payment equal to the bill and answers status and settlement', async () => {
      expect(await pay('aquaco', 'PL-AQ-1', '778899')).toMatchObject({
        outcome: 'CONFIRMED',
      });
      expect(await gateway.queryStatus('aquaco', 'PL-AQ-1')).toMatchObject({
        outcome: 'CONFIRMED',
      });
      const records = await gateway.fetchSettlement('aquaco', '2026-12-17');
      expect(records.map((record) => record.paymentRef)).toEqual(['PL-AQ-1']);
    });

    it('refuses a payment above the bill amount with a plain-language reason', async () => {
      const result = await pay('aquaco', 'PL-AQ-2', '778899', '400.00');
      expect(result).toMatchObject({
        outcome: 'REFUSED',
        reasonCode: 'AQ-204',
      });
      if (result.outcome === 'REFUSED') {
        expect(result.reasonMessage).toContain('higher than the water bill');
      }
    });

    it('translates a suspended-account fault into a refusal', async () => {
      await mocks.control('/control/aquaco/mode', {
        mode: 'refuse',
        code: 'AQ-301',
      });
      const result = await pay('aquaco', 'PL-AQ-3', '778899');
      expect(result).toMatchObject({
        outcome: 'REFUSED',
        reasonCode: 'AQ-301',
      });
    });

    it('treats an internal AquaCo error as an unknown outcome', async () => {
      await mocks.control('/control/aquaco/mode', { mode: 'error' });
      expect(await pay('aquaco', 'PL-AQ-4', '778899')).toMatchObject({
        outcome: 'UNKNOWN',
      });
    });
  });

  describe('TopUpNet', () => {
    it('rejects an invalid mobile number at inquiry', async () => {
      expect(
        await gateway.inquire('topupnet', {
          subscriberRef: '123',
          requestedAmount: Money.of('50.00'),
        }),
      ).toEqual({ found: false, reason: 'INVALID_SUBSCRIBER' });
    });

    it('echoes the requested amount for a valid mobile number', async () => {
      const result = await gateway.inquire('topupnet', {
        subscriberRef: '01012345678',
        requestedAmount: Money.of('50.00'),
      });
      expect(result.found).toBe(true);
    });

    it('accepts a top-up as pending and resolves it after the callback', async () => {
      expect(await pay('topupnet', 'PL-TN-1', '01012345678', '50.00')).toEqual({
        outcome: 'PENDING',
      });
      expect(await gateway.queryStatus('topupnet', 'PL-TN-1')).toEqual({
        outcome: 'PENDING',
      });
      await mocks.control('/control/topupnet/callback', {
        reference: 'PL-TN-1',
        status: 'success',
        times: 0,
      });
      expect(await gateway.queryStatus('topupnet', 'PL-TN-1')).toMatchObject({
        outcome: 'CONFIRMED',
      });
    });

    it('refuses an invalid mobile number at payment', async () => {
      expect(await pay('topupnet', 'PL-TN-2', '123', '50.00')).toMatchObject({
        outcome: 'REFUSED',
        reasonCode: 'INVALID_MSISDN',
      });
    });
  });

  describe('failures and isolation', () => {
    it('turns a biller that answers after the timeout into UNKNOWN and finds the payment later', async () => {
      await mocks.control('/control/electroco/mode', {
        mode: 'delay',
        delayMs: 1500,
      });
      const result = await pay('electroco', 'PL-SLOW-1', '123456');
      expect(result).toEqual({ outcome: 'UNKNOWN', cause: 'BILLER_TIMEOUT' });
      await mocks.control('/control/electroco/mode', { mode: 'normal' });
      expect(await gateway.queryStatus('electroco', 'PL-SLOW-1')).toMatchObject(
        { outcome: 'CONFIRMED' },
      );
    });

    it('turns an unreachable biller into UNKNOWN and fails inquiries with a technical error', async () => {
      await mocks.control('/control/electroco/mode', { mode: 'down' });
      expect(await pay('electroco', 'PL-DOWN-1', '123456')).toEqual({
        outcome: 'UNKNOWN',
        cause: 'BILLER_UNAVAILABLE',
      });
      await expect(
        gateway.inquire('electroco', { subscriberRef: '123456' }),
      ).rejects.toBeInstanceOf(BillerUnavailableError);
    });

    it('keeps other billers working while one is down', async () => {
      await mocks.control('/control/electroco/mode', { mode: 'down' });
      const started = Date.now();
      const result = await pay('aquaco', 'PL-ISO-1', '778899');
      expect(result).toMatchObject({ outcome: 'CONFIRMED' });
      expect(Date.now() - started).toBeLessThan(400);
    });

    it('records every biller call for support to inspect', async () => {
      await pay('electroco', 'PL-REC-1', '123456');
      const rows = await context.app
        .get(DataSource)
        .query(
          `SELECT biller_code, request_type, outcome FROM biller_request WHERE payment_ref = 'PL-REC-1'`,
        );
      expect(rows).toEqual([
        { biller_code: 'electroco', request_type: 'PAY', outcome: 'CONFIRMED' },
      ]);
    });

    it('rejects an unknown biller code', async () => {
      await expect(pay('nobody', 'PL-X', '1')).rejects.toMatchObject({
        code: 'BILLER_UNSUPPORTED',
      });
    });
  });
});
