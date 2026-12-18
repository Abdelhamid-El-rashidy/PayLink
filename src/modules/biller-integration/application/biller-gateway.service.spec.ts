import { Money } from '../../../common/domain/money';
import {
  BillerAdapter,
  BillerCapabilities,
  BillerPaymentRequest,
  BillerPaymentResult,
  InquiryResult,
  SettlementRecord,
} from '../domain/biller-contracts';
import {
  BillerBusyError,
  BillerTimeoutError,
  UnsupportedBillerError,
} from '../domain/biller-errors';
import { BillerAdapterRegistry } from './biller-adapter.registry';
import { BillerGateway } from './biller-gateway.service';
import { BillerIntegrationSettings } from './biller-integration.settings';
import {
  BillerRequestRecord,
  BillerRequestRecorder,
} from './biller-request.recorder';

class ScriptedAdapter implements BillerAdapter {
  readonly capabilities: BillerCapabilities = {
    responseMode: 'SYNCHRONOUS',
    supportsLiveInquiry: true,
    pendingDeadlineMs: 10000,
  };
  payBehaviour: () => Promise<BillerPaymentResult> = async () => ({
    outcome: 'CONFIRMED',
  });

  constructor(readonly code: string) {}

  async inquire(): Promise<InquiryResult> {
    return { found: true, amountDue: Money.of('10.00') };
  }
  async pay(_request: BillerPaymentRequest): Promise<BillerPaymentResult> {
    return this.payBehaviour();
  }
  async queryStatus(): Promise<BillerPaymentResult> {
    return { outcome: 'PENDING' };
  }
  async fetchSettlement(): Promise<SettlementRecord[]> {
    return [];
  }
}

class MemoryRecorder extends BillerRequestRecorder {
  readonly records: BillerRequestRecord[] = [];

  constructor() {
    super(undefined as never);
  }

  async record(entry: BillerRequestRecord): Promise<void> {
    this.records.push(entry);
  }
}

function buildGateway(adapters: BillerAdapter[], maxConcurrency = 5) {
  const recorder = new MemoryRecorder();
  const settings = { maxConcurrency } as BillerIntegrationSettings;
  const gateway = new BillerGateway(
    new BillerAdapterRegistry(adapters),
    recorder,
    settings,
  );
  return { gateway, recorder };
}

const request = {
  paymentRef: 'PL-1',
  subscriberRef: '123',
  amount: Money.of('10.00'),
};

describe('BillerGateway', () => {
  it('routes a call to the adapter registered for the biller code', async () => {
    const { gateway } = buildGateway([
      new ScriptedAdapter('one'),
      new ScriptedAdapter('two'),
    ]);
    expect(await gateway.pay('two', request)).toEqual({ outcome: 'CONFIRMED' });
  });

  it('works with a brand new biller registered without changing anything else (hard case 8)', async () => {
    const newcomer = new ScriptedAdapter('waterco');
    newcomer.payBehaviour = async () => ({
      outcome: 'REFUSED',
      reasonCode: 'W-1',
      reasonMessage: 'Refused by WaterCo',
    });
    const { gateway } = buildGateway([new ScriptedAdapter('one'), newcomer]);

    expect(gateway.isAvailable('waterco')).toBe(true);
    expect(gateway.registeredCodes()).toEqual(['one', 'waterco']);
    expect(await gateway.pay('waterco', request)).toMatchObject({
      outcome: 'REFUSED',
      reasonCode: 'W-1',
    });
  });

  it('reports an unregistered biller as unavailable and rejects calls to it', async () => {
    const { gateway } = buildGateway([new ScriptedAdapter('one')]);
    expect(gateway.isAvailable('netco')).toBe(false);
    await expect(gateway.pay('netco', request)).rejects.toBeInstanceOf(
      UnsupportedBillerError,
    );
  });

  it('turns a technical error during payment into an unknown outcome and never into a failure', async () => {
    const adapter = new ScriptedAdapter('one');
    adapter.payBehaviour = async () => {
      throw new BillerTimeoutError('too slow');
    };
    const { gateway } = buildGateway([adapter]);
    expect(await gateway.pay('one', request)).toEqual({
      outcome: 'UNKNOWN',
      cause: 'BILLER_TIMEOUT',
    });
  });

  it('turns an unexpected adapter bug during payment into an unknown outcome', async () => {
    const adapter = new ScriptedAdapter('one');
    adapter.payBehaviour = async () => {
      throw new TypeError('bug');
    };
    const { gateway } = buildGateway([adapter]);
    expect(await gateway.pay('one', request)).toEqual({
      outcome: 'UNKNOWN',
      cause: 'ADAPTER_ERROR',
    });
  });

  it('lets inquiry errors reach the caller', async () => {
    const adapter = new ScriptedAdapter('one');
    adapter.inquire = async () => {
      throw new BillerTimeoutError('too slow');
    };
    const { gateway } = buildGateway([adapter]);
    await expect(
      gateway.inquire('one', { subscriberRef: '1' }),
    ).rejects.toBeInstanceOf(BillerTimeoutError);
  });

  it('records each call with its outcome', async () => {
    const { gateway, recorder } = buildGateway([new ScriptedAdapter('one')]);
    await gateway.pay('one', request);
    await gateway.queryStatus('one', 'PL-1');
    expect(recorder.records.map((record) => record.requestType)).toEqual([
      'PAY',
      'STATUS',
    ]);
    expect(recorder.records[0]).toMatchObject({
      billerCode: 'one',
      paymentRef: 'PL-1',
      outcome: 'CONFIRMED',
    });
  });

  it('rejects work beyond the per-biller concurrency limit without affecting other billers', async () => {
    const { gateway } = buildGateway(
      [new ScriptedAdapter('one'), new ScriptedAdapter('two')],
      1,
    );
    let release: () => void = () => undefined;
    const blocker = new Promise<void>((resolve) => {
      release = resolve;
    });
    const running = gateway.withCapacity('one', () => blocker);

    await expect(
      gateway.withCapacity('one', async () => 'second'),
    ).rejects.toBeInstanceOf(BillerBusyError);
    await expect(
      gateway.withCapacity('two', async () => 'other'),
    ).resolves.toBe('other');

    release();
    await running;
    await expect(
      gateway.withCapacity('one', async () => 'again'),
    ).resolves.toBe('again');
  });

  it('frees the capacity slot when the work throws', async () => {
    const { gateway } = buildGateway([new ScriptedAdapter('one')], 1);
    await expect(
      gateway.withCapacity('one', async () => {
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');
    await expect(gateway.withCapacity('one', async () => 'ok')).resolves.toBe(
      'ok',
    );
  });
});

describe('BillerAdapterRegistry', () => {
  it('refuses two adapters with the same code', () => {
    expect(
      () =>
        new BillerAdapterRegistry([
          new ScriptedAdapter('one'),
          new ScriptedAdapter('one'),
        ]),
    ).toThrow('Duplicate biller adapter code one');
  });
});
