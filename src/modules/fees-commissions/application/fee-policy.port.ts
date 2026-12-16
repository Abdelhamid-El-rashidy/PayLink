import { Money } from '../../../common/domain/money';
import { FeeQuote } from '../domain/fee-calculator';

export type ServiceType = 'ELECTRICITY' | 'WATER' | 'MOBILE_TOPUP' | 'INTERNET';

export interface FeeQuoteInput {
  billerId: string;
  serviceType: ServiceType;
  billAmount: Money;
  now: Date;
}

export abstract class FeePolicy {
  abstract quote(input: FeeQuoteInput): Promise<FeeQuote>;
}
