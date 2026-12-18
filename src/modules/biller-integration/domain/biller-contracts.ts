import { Money } from '../../../common/domain/money';

export type ResponseMode = 'SYNCHRONOUS' | 'ASYNC_CALLBACK' | 'BATCH';

export interface BillerCapabilities {
  responseMode: ResponseMode;
  supportsLiveInquiry: boolean;
  pendingDeadlineMs: number;
}

export interface InquiryRequest {
  subscriberRef: string;
  requestedAmount?: Money;
}

export type InquiryResult =
  | { found: true; amountDue: Money; customerName?: string }
  | {
      found: false;
      reason: 'NOT_FOUND' | 'INVALID_SUBSCRIBER' | 'AMOUNT_REQUIRED';
    };

export interface BillerPaymentRequest {
  paymentRef: string;
  subscriberRef: string;
  amount: Money;
}

export type BillerPaymentResult =
  | { outcome: 'CONFIRMED'; billerReference?: string }
  | { outcome: 'REFUSED'; reasonCode: string; reasonMessage: string }
  | { outcome: 'PENDING' }
  | { outcome: 'UNKNOWN'; cause: string };

export interface SettlementRecord {
  paymentRef: string;
  amount: Money;
  paidAt: Date;
}

export interface BillerAdapter {
  readonly code: string;
  readonly capabilities: BillerCapabilities;
  inquire(request: InquiryRequest): Promise<InquiryResult>;
  pay(request: BillerPaymentRequest): Promise<BillerPaymentResult>;
  queryStatus(paymentRef: string): Promise<BillerPaymentResult>;
  fetchSettlement(date: string): Promise<SettlementRecord[]>;
}
