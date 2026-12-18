import { Money } from '../domain/money';

export type PaymentStateName =
  | 'INITIATED'
  | 'FUNDS_HELD'
  | 'REJECTED'
  | 'SENT_TO_BILLER'
  | 'COMPLETED'
  | 'FAILED'
  | 'UNKNOWN'
  | 'REFUNDED';

export type OutcomeSource =
  'BILLER_RESPONSE' | 'REQUERY' | 'CALLBACK' | 'SETTLEMENT' | 'BATCH_RESULT';

export interface FailureReason {
  code: string;
  message: string;
}

export interface PaymentSnapshot {
  paymentRef: string;
  accountId: string;
  billerCode: string;
  subscriberRef: string;
  billAmount: Money;
  serviceFee: Money;
  totalAmount: Money;
  state: PaymentStateName;
  sentToBillerAt?: Date;
}

export interface OutcomeResult {
  applied: boolean;
  state: PaymentStateName;
}

export abstract class PaymentOutcomePort {
  abstract markSentToBiller(
    paymentRef: string,
  ): Promise<PaymentSnapshot | null>;
  abstract complete(
    paymentRef: string,
    source: OutcomeSource,
  ): Promise<OutcomeResult>;
  abstract fail(
    paymentRef: string,
    reason: FailureReason,
    source: OutcomeSource,
  ): Promise<OutcomeResult>;
  abstract markUnknown(
    paymentRef: string,
    cause: string,
  ): Promise<OutcomeResult>;
}

export abstract class PaymentQueryPort {
  abstract findByRef(paymentRef: string): Promise<PaymentSnapshot | null>;
  abstract findByBillerAndDate(
    billerCode: string,
    date: string,
  ): Promise<PaymentSnapshot[]>;
  abstract findByBillerAndState(
    billerCode: string,
    state: PaymentStateName,
    olderThan?: Date,
  ): Promise<PaymentSnapshot[]>;
}
