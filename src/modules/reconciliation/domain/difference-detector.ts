import { Money } from '../../../common/domain/money';
import { PaymentStateName } from '../../../common/ports/payment.ports';

export type DifferenceType =
  'PAYLINK_ONLY' | 'BILLER_ONLY' | 'AMOUNT_MISMATCH' | 'UNKNOWN_REFERENCE';

export interface ReconciliationPayment {
  paymentRef: string;
  state: PaymentStateName;
  billAmount: Money;
  sentToBillerAt?: Date;
}

export interface ReconciliationRecord {
  paymentRef: string;
  amount: Money;
}

export interface Difference {
  paymentRef: string;
  type: DifferenceType;
  paylinkState: PaymentStateName | null;
  paylinkAmount: Money | null;
  billerAmount: Money | null;
}

export interface Resolution {
  paymentRef: string;
  action: 'COMPLETE' | 'FAIL';
}

export interface DetectionResult {
  matched: string[];
  differences: Difference[];
  resolutions: Resolution[];
}

export interface DetectionOptions {
  now: Date;
  unknownGraceMs: number;
}

const NEVER_PAID_STATES: readonly PaymentStateName[] = [
  'FAILED',
  'REFUNDED',
  'REJECTED',
];

export function detectDifferences(
  payments: readonly ReconciliationPayment[],
  records: readonly ReconciliationRecord[],
  options: DetectionOptions,
): DetectionResult {
  const recordsByRef = new Map(
    records.map((record) => [record.paymentRef, record]),
  );
  const paymentRefs = new Set(payments.map((payment) => payment.paymentRef));
  const result: DetectionResult = {
    matched: [],
    differences: [],
    resolutions: [],
  };

  for (const payment of payments) {
    const record = recordsByRef.get(payment.paymentRef);
    if (payment.state === 'COMPLETED') {
      compareCompleted(payment, record, result);
    } else if (payment.state === 'UNKNOWN') {
      resolveUnknown(payment, record, options, result);
    } else if (NEVER_PAID_STATES.includes(payment.state) && record) {
      result.differences.push(difference(payment, 'BILLER_ONLY', record));
    }
  }

  for (const record of records) {
    if (!paymentRefs.has(record.paymentRef)) {
      result.differences.push({
        paymentRef: record.paymentRef,
        type: 'UNKNOWN_REFERENCE',
        paylinkState: null,
        paylinkAmount: null,
        billerAmount: record.amount,
      });
    }
  }
  return result;
}

function compareCompleted(
  payment: ReconciliationPayment,
  record: ReconciliationRecord | undefined,
  result: DetectionResult,
): void {
  if (!record) {
    result.differences.push(difference(payment, 'PAYLINK_ONLY', undefined));
    return;
  }
  if (!record.amount.equals(payment.billAmount)) {
    result.differences.push(difference(payment, 'AMOUNT_MISMATCH', record));
    return;
  }
  result.matched.push(payment.paymentRef);
}

function resolveUnknown(
  payment: ReconciliationPayment,
  record: ReconciliationRecord | undefined,
  options: DetectionOptions,
  result: DetectionResult,
): void {
  if (record) {
    result.resolutions.push({
      paymentRef: payment.paymentRef,
      action: 'COMPLETE',
    });
    if (!record.amount.equals(payment.billAmount)) {
      result.differences.push(difference(payment, 'AMOUNT_MISMATCH', record));
    } else {
      result.matched.push(payment.paymentRef);
    }
    return;
  }
  const sentAt = payment.sentToBillerAt;
  if (
    sentAt &&
    options.now.getTime() - sentAt.getTime() >= options.unknownGraceMs
  ) {
    result.resolutions.push({ paymentRef: payment.paymentRef, action: 'FAIL' });
  }
}

function difference(
  payment: ReconciliationPayment,
  type: DifferenceType,
  record: ReconciliationRecord | undefined,
): Difference {
  return {
    paymentRef: payment.paymentRef,
    type,
    paylinkState: payment.state,
    paylinkAmount: payment.billAmount,
    billerAmount: record ? record.amount : null,
  };
}
