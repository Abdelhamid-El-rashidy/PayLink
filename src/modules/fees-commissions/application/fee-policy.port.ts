import { Money } from '../../../common/domain/money';
import { FeeQuote } from '../domain/fee-calculator';
import type { ServiceType } from '../../biller-catalog';

export type { ServiceType } from '../../biller-catalog';

export interface FeeQuoteInput {
  billerId: string;
  serviceType: ServiceType;
  billAmount: Money;
  now: Date;
}

export abstract class FeePolicy {
  abstract quote(input: FeeQuoteInput): Promise<FeeQuote>;
}
