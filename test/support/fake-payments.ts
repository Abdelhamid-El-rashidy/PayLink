import { Money } from '../../src/common/domain/money';
import { Clock } from '../../src/common/domain/clock';
import {
  PaymentEventPayload,
  PaymentEventType,
} from '../../src/common/events/payment-events';
import {
  FailureReason,
  OutcomeResult,
  OutcomeSource,
  PaymentOutcomePort,
  PaymentQueryPort,
  PaymentSnapshot,
  PaymentStateName,
} from '../../src/common/ports/payment.ports';

export interface SeedPayment {
  paymentRef: string;
  accountId?: string;
  billerCode: string;
  subscriberRef?: string;
  billAmount?: string;
  serviceFee?: string;
  state: PaymentStateName;
  sentToBillerAt?: Date;
}

type Publisher = (type: string, payload: PaymentEventPayload) => Promise<void>;

const BILLER_NAMES: Record<string, string> = {
  electroco: 'ElectroCo',
  aquaco: 'AquaCo',
  topupnet: 'TopUpNet',
};

export class FakePaymentStore {
  private readonly payments = new Map<string, PaymentSnapshot>();
  private readonly reasons = new Map<string, string>();
  private publisher: Publisher = async () => undefined;

  constructor(readonly clock: Clock) {}

  bind(publisher: Publisher): void {
    this.publisher = publisher;
  }

  seed(input: SeedPayment): PaymentSnapshot {
    const billAmount = Money.of(input.billAmount ?? '350.00');
    const serviceFee = Money.of(input.serviceFee ?? '2.50');
    const snapshot: PaymentSnapshot = {
      paymentRef: input.paymentRef,
      accountId: input.accountId ?? '11111111-1111-4111-8111-111111111111',
      billerCode: input.billerCode,
      subscriberRef: input.subscriberRef ?? '123456',
      billAmount,
      serviceFee,
      totalAmount: billAmount.add(serviceFee),
      state: input.state,
      sentToBillerAt: input.sentToBillerAt,
    };
    this.payments.set(snapshot.paymentRef, snapshot);
    return snapshot;
  }

  get(paymentRef: string): PaymentSnapshot | null {
    const payment = this.payments.get(paymentRef);
    return payment ? { ...payment } : null;
  }

  all(): PaymentSnapshot[] {
    return [...this.payments.values()].map((payment) => ({ ...payment }));
  }

  reasonFor(paymentRef: string): string | undefined {
    return this.reasons.get(paymentRef);
  }

  async emit(
    type: string,
    paymentRef: string,
    extras: Partial<PaymentEventPayload> = {},
  ): Promise<void> {
    const payment = this.payments.get(paymentRef);
    if (!payment) throw new Error(`Unknown payment ${paymentRef}`);
    await this.publisher(type, {
      paymentRef,
      accountId: payment.accountId,
      billerCode: payment.billerCode,
      billerName: BILLER_NAMES[payment.billerCode] ?? payment.billerCode,
      subscriberRef: payment.subscriberRef,
      billAmount: payment.billAmount.toString(),
      serviceFee: payment.serviceFee.toString(),
      totalAmount: payment.totalAmount.toString(),
      state: payment.state,
      ...extras,
    });
  }

  transition(
    paymentRef: string,
    from: PaymentStateName[],
    to: PaymentStateName,
  ): PaymentSnapshot | null {
    const payment = this.payments.get(paymentRef);
    if (!payment || !from.includes(payment.state)) return null;
    payment.state = to;
    return payment;
  }

  setReason(paymentRef: string, reason: string): void {
    this.reasons.set(paymentRef, reason);
  }
}

export class FakePaymentOutcome extends PaymentOutcomePort {
  constructor(private readonly store: FakePaymentStore) {
    super();
  }

  async markSentToBiller(paymentRef: string): Promise<PaymentSnapshot | null> {
    const payment = this.store.transition(
      paymentRef,
      ['FUNDS_HELD'],
      'SENT_TO_BILLER',
    );
    if (!payment) return null;
    payment.sentToBillerAt = this.store.clock.now();
    return { ...payment };
  }

  async complete(
    paymentRef: string,
    _source: OutcomeSource,
  ): Promise<OutcomeResult> {
    const payment = this.store.transition(
      paymentRef,
      ['SENT_TO_BILLER', 'UNKNOWN'],
      'COMPLETED',
    );
    if (!payment) return this.unchanged(paymentRef);
    await this.store.emit(PaymentEventType.COMPLETED, paymentRef);
    return { applied: true, state: 'COMPLETED' };
  }

  async fail(
    paymentRef: string,
    reason: FailureReason,
    _source: OutcomeSource,
  ): Promise<OutcomeResult> {
    const payment = this.store.transition(
      paymentRef,
      ['SENT_TO_BILLER', 'UNKNOWN'],
      'FAILED',
    );
    if (!payment) return this.unchanged(paymentRef);
    this.store.setReason(paymentRef, reason.message);
    await this.store.emit(PaymentEventType.FAILED, paymentRef, {
      failureReason: reason.message,
    });
    payment.state = 'REFUNDED';
    await this.store.emit(PaymentEventType.REFUNDED, paymentRef, {
      refundKind: 'AUTOMATIC',
    });
    return { applied: true, state: 'REFUNDED' };
  }

  async markUnknown(
    paymentRef: string,
    _cause: string,
  ): Promise<OutcomeResult> {
    const payment = this.store.transition(
      paymentRef,
      ['SENT_TO_BILLER'],
      'UNKNOWN',
    );
    if (!payment) return this.unchanged(paymentRef);
    await this.store.emit(PaymentEventType.UNKNOWN, paymentRef);
    return { applied: true, state: 'UNKNOWN' };
  }

  private unchanged(paymentRef: string): OutcomeResult {
    const payment = this.store.get(paymentRef);
    return { applied: false, state: payment?.state ?? 'INITIATED' };
  }
}

export class FakePaymentQuery extends PaymentQueryPort {
  constructor(private readonly store: FakePaymentStore) {
    super();
  }

  async findByRef(paymentRef: string): Promise<PaymentSnapshot | null> {
    return this.store.get(paymentRef);
  }

  async findByBillerAndDate(
    billerCode: string,
    _date: string,
  ): Promise<PaymentSnapshot[]> {
    return this.store.all().filter((p) => p.billerCode === billerCode);
  }

  async findByBillerAndState(
    billerCode: string,
    state: PaymentStateName,
    olderThan?: Date,
  ): Promise<PaymentSnapshot[]> {
    return this.store
      .all()
      .filter((payment) => payment.billerCode === billerCode)
      .filter((payment) => payment.state === state)
      .filter(
        (payment) =>
          !olderThan ||
          (payment.sentToBillerAt !== undefined &&
            payment.sentToBillerAt.getTime() <= olderThan.getTime()),
      );
  }
}
