import { Money } from '../../../../common/domain/money';
import { Tx } from '../../../../common/infrastructure/unit-of-work';
import { PaymentState } from '../../domain/payment-state';

export type PaymentRecord = {
  id: string;
  paymentRef: string;
  idempotencyKey: string;
  accountId: string;
  agentAccountId?: string | null;
  billerId: string;
  serviceId: string;
  subscriberRef: string;
  state: PaymentState;
  billAmount: Money;
  serviceFee: Money;
  totalAmount: Money;
  failureReason: string | null;
  retryCount: number;
  nextRetryAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export abstract class PaymentRepository {
  abstract insert(record: PaymentRecord, tx: Tx): Promise<void>;

  abstract findById(id: string, tx?: Tx): Promise<PaymentRecord | null>;

  abstract findByRef(ref: string, tx?: Tx): Promise<PaymentRecord | null>;

  abstract findByAccount(
    accountId: string,
    limit: number,
    offset: number,
    tx?: Tx,
  ): Promise<{ items: PaymentRecord[]; total: number }>;

  /**
   * Transitions a payment from `from` to `to` using compare-and-set on the current state.
   * Throws if the row is not currently in state `from`.
   */
  abstract updateState(
    id: string,
    from: PaymentState,
    to: PaymentState,
    reason: string | null,
    tx: Tx,
  ): Promise<void>;

  abstract findDueUnknown(
    now: Date,
    limit: number,
    tx: Tx,
  ): Promise<PaymentRecord[]>;

  abstract scheduleRetry(
    id: string,
    retryCount: number,
    nextRetryAt: Date | null,
    tx: Tx,
  ): Promise<void>;
}
