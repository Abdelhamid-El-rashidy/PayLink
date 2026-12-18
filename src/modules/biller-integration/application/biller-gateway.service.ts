import { Injectable, Logger } from '@nestjs/common';
import {
  BillerCapabilities,
  BillerPaymentRequest,
  BillerPaymentResult,
  InquiryRequest,
  InquiryResult,
  SettlementRecord,
} from '../domain/biller-contracts';
import { BillerConcurrencyGuard } from '../domain/biller-concurrency-guard';
import { BillerBusyError } from '../domain/biller-errors';
import { BillerAdapterRegistry } from './biller-adapter.registry';
import {
  BillerRequestRecord,
  BillerRequestRecorder,
} from './biller-request.recorder';
import { BillerIntegrationSettings } from './biller-integration.settings';

@Injectable()
export class BillerGateway {
  private readonly logger = new Logger(BillerGateway.name);
  private readonly guard: BillerConcurrencyGuard;

  constructor(
    private readonly registry: BillerAdapterRegistry,
    private readonly recorder: BillerRequestRecorder,
    settings: BillerIntegrationSettings,
  ) {
    this.guard = new BillerConcurrencyGuard(settings.maxConcurrency);
  }

  isAvailable(billerCode: string): boolean {
    return this.registry.has(billerCode);
  }

  registeredCodes(): string[] {
    return this.registry.codes();
  }

  capabilitiesOf(billerCode: string): BillerCapabilities {
    return this.registry.get(billerCode).capabilities;
  }

  async withCapacity<T>(
    billerCode: string,
    work: () => Promise<T>,
  ): Promise<T> {
    if (!this.guard.tryAcquire(billerCode))
      throw new BillerBusyError(billerCode);
    try {
      return await work();
    } finally {
      this.guard.release(billerCode);
    }
  }

  async inquire(
    billerCode: string,
    request: InquiryRequest,
  ): Promise<InquiryResult> {
    const adapter = this.registry.get(billerCode);
    return this.measured(
      { billerCode, requestType: 'INQUIRY' },
      () => adapter.inquire(request),
      (result) => (result.found === true ? 'FOUND' : result.reason),
    );
  }

  async pay(
    billerCode: string,
    request: BillerPaymentRequest,
  ): Promise<BillerPaymentResult> {
    const adapter = this.registry.get(billerCode);
    try {
      return await this.measured(
        { billerCode, requestType: 'PAY', paymentRef: request.paymentRef },
        () => adapter.pay(request),
        (result) => result.outcome,
      );
    } catch (error) {
      return this.unknownFrom(error, request.paymentRef);
    }
  }

  async queryStatus(
    billerCode: string,
    paymentRef: string,
  ): Promise<BillerPaymentResult> {
    const adapter = this.registry.get(billerCode);
    try {
      return await this.measured(
        { billerCode, requestType: 'STATUS', paymentRef },
        () => adapter.queryStatus(paymentRef),
        (result) => result.outcome,
      );
    } catch (error) {
      return this.unknownFrom(error, paymentRef);
    }
  }

  async fetchSettlement(
    billerCode: string,
    date: string,
  ): Promise<SettlementRecord[]> {
    const adapter = this.registry.get(billerCode);
    return this.measured(
      { billerCode, requestType: 'SETTLEMENT' },
      () => adapter.fetchSettlement(date),
      (records) => `${records.length} records`,
    );
  }

  private async measured<T>(
    base: Pick<
      BillerRequestRecord,
      'billerCode' | 'requestType' | 'paymentRef'
    >,
    call: () => Promise<T>,
    describe: (result: T) => string,
  ): Promise<T> {
    const startedAt = Date.now();
    try {
      const result = await call();
      await this.recorder.record({
        ...base,
        outcome: describe(result),
        durationMs: Date.now() - startedAt,
      });
      return result;
    } catch (error) {
      await this.recorder.record({
        ...base,
        outcome: 'ERROR',
        durationMs: Date.now() - startedAt,
        error: error instanceof Error ? error.message : String(error),
      });
      throw error;
    }
  }

  private unknownFrom(error: unknown, paymentRef: string): BillerPaymentResult {
    const cause =
      error instanceof Error && 'code' in error
        ? String((error as { code: unknown }).code)
        : 'ADAPTER_ERROR';
    this.logger.warn(
      `Payment ${paymentRef} outcome unknown (${cause}): ${error instanceof Error ? error.message : String(error)}`,
    );
    return { outcome: 'UNKNOWN', cause };
  }
}
