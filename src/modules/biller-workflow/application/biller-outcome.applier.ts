import { Injectable } from '@nestjs/common';
import {
  OutcomeSource,
  PaymentOutcomePort,
} from '../../../common/ports/payment.ports';
import { BillerPaymentResult } from '../../biller-integration';

export type DefinitiveResolution = 'COMPLETED' | 'FAILED' | 'INCONCLUSIVE';

@Injectable()
export class BillerOutcomeApplier {
  constructor(private readonly outcome: PaymentOutcomePort) {}

  async applyDefinitive(
    paymentRef: string,
    result: BillerPaymentResult,
    source: OutcomeSource,
  ): Promise<DefinitiveResolution> {
    if (result.outcome === 'CONFIRMED') {
      await this.outcome.complete(paymentRef, source);
      return 'COMPLETED';
    }
    if (result.outcome === 'REFUSED') {
      await this.outcome.fail(
        paymentRef,
        { code: result.reasonCode, message: result.reasonMessage },
        source,
      );
      return 'FAILED';
    }
    return 'INCONCLUSIVE';
  }
}
