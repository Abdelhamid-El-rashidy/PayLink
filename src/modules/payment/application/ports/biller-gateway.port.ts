import { Money } from '../../../../common/domain/money';

export type BillInquiryResult = {
  billerReference: string;
  amountDue: Money;
};

export type BillerPayResult = {
  /** `'ACCEPTED_PENDING'` is returned by async billers such as TopUpNet. */
  outcome: 'CONFIRMED' | 'REFUSED' | 'ACCEPTED_PENDING';
  reason?: string;
};

export type BillerQueryResult = {
  outcome: 'CONFIRMED' | 'REFUSED' | 'NOT_FOUND' | 'PENDING';
  reason?: string;
};

export abstract class BillerGatewayPort {
  /**
   * Queries the biller for the current bill due for `subscriberRef`.
   * Throws `BillNotFoundError` when the bill or subscriber is unknown.
   */
  abstract inquire(
    billerId: string,
    subscriberRef: string,
    requestedAmount?: Money,
  ): Promise<BillInquiryResult>;

  /**
   * Submits a bill payment to the biller gateway.
   * Throws `BillerTimeoutError` after the 10-second biller timeout (enforced by the adapter).
   */
  abstract pay(
    billerId: string,
    paymentRef: string,
    subscriberRef: string,
    amount: Money,
  ): Promise<BillerPayResult>;

  /** Queries the biller for the status of a previously submitted payment. */
  abstract queryPayment(
    billerId: string,
    paymentRef: string,
  ): Promise<BillerQueryResult>;
}
