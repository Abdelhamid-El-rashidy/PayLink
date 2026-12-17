import { InvalidStateTransitionError } from '../../../common/domain/errors';

export enum PaymentState {
  INITIATED = 'INITIATED',
  FUNDS_HELD = 'FUNDS_HELD',
  REJECTED = 'REJECTED',
  SENT_TO_BILLER = 'SENT_TO_BILLER',
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  UNKNOWN = 'UNKNOWN',
  REFUNDED = 'REFUNDED',
}

const ALLOWED_TRANSITIONS: ReadonlyMap<
  PaymentState,
  ReadonlySet<PaymentState>
> = new Map<PaymentState, ReadonlySet<PaymentState>>([
  [
    PaymentState.INITIATED,
    new Set([PaymentState.FUNDS_HELD, PaymentState.REJECTED]),
  ],
  [PaymentState.FUNDS_HELD, new Set([PaymentState.SENT_TO_BILLER])],
  [PaymentState.REJECTED, new Set()],
  [
    PaymentState.SENT_TO_BILLER,
    new Set([
      PaymentState.COMPLETED,
      PaymentState.FAILED,
      PaymentState.UNKNOWN,
    ]),
  ],
  [PaymentState.COMPLETED, new Set()],
  [PaymentState.FAILED, new Set([PaymentState.REFUNDED])],
  [
    PaymentState.UNKNOWN,
    new Set([PaymentState.COMPLETED, PaymentState.FAILED]),
  ],
  [PaymentState.REFUNDED, new Set()],
]);

export function canTransition(from: PaymentState, to: PaymentState): boolean {
  return ALLOWED_TRANSITIONS.get(from)?.has(to) ?? false;
}

export function assertTransition(from: PaymentState, to: PaymentState): void {
  if (!canTransition(from, to)) {
    throw new InvalidStateTransitionError(from, to);
  }
}

export function isFinal(state: PaymentState): boolean {
  return (ALLOWED_TRANSITIONS.get(state)?.size ?? 0) === 0;
}
