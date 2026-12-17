import {
  DomainError,
  InvalidStateTransitionError,
} from '../../../common/domain/errors';
import {
  PaymentState,
  assertTransition,
  canTransition,
  isFinal,
} from './payment-state';

const ALL_STATES: readonly PaymentState[] = [
  PaymentState.INITIATED,
  PaymentState.FUNDS_HELD,
  PaymentState.REJECTED,
  PaymentState.SENT_TO_BILLER,
  PaymentState.COMPLETED,
  PaymentState.FAILED,
  PaymentState.UNKNOWN,
  PaymentState.REFUNDED,
];

const ALLOWED_MAP: Record<PaymentState, readonly PaymentState[]> = {
  [PaymentState.INITIATED]: [PaymentState.FUNDS_HELD, PaymentState.REJECTED],
  [PaymentState.FUNDS_HELD]: [PaymentState.SENT_TO_BILLER],
  [PaymentState.REJECTED]: [],
  [PaymentState.SENT_TO_BILLER]: [
    PaymentState.COMPLETED,
    PaymentState.FAILED,
    PaymentState.UNKNOWN,
  ],
  [PaymentState.COMPLETED]: [],
  [PaymentState.FAILED]: [PaymentState.REFUNDED],
  [PaymentState.UNKNOWN]: [PaymentState.COMPLETED, PaymentState.FAILED],
  [PaymentState.REFUNDED]: [],
};

const ALLOWED_TRANSITIONS: Array<[PaymentState, PaymentState]> =
  ALL_STATES.flatMap((from) =>
    ALLOWED_MAP[from].map((to): [PaymentState, PaymentState] => [from, to]),
  );

const FORBIDDEN_TRANSITIONS: Array<[PaymentState, PaymentState]> =
  ALL_STATES.flatMap((from) =>
    ALL_STATES.filter((to) => !ALLOWED_MAP[from].includes(to)).map(
      (to): [PaymentState, PaymentState] => [from, to],
    ),
  );

const FINAL_STATES = new Set<PaymentState>([
  PaymentState.COMPLETED,
  PaymentState.REJECTED,
  PaymentState.REFUNDED,
]);

const FINAL_STATE_CASES: Array<[PaymentState, boolean]> = ALL_STATES.map(
  (state) => [state, FINAL_STATES.has(state)],
);

describe('PaymentState state machine', () => {
  it('covers all 8 states and all 64 state pairs', () => {
    expect(new Set(ALL_STATES).size).toBe(8);
    expect(ALLOWED_TRANSITIONS.length + FORBIDDEN_TRANSITIONS.length).toBe(64);
  });

  describe('canTransition', () => {
    it.each(ALLOWED_TRANSITIONS)('allows %s -> %s', (from, to) => {
      expect(canTransition(from, to)).toBe(true);
    });

    it.each(FORBIDDEN_TRANSITIONS)('forbids %s -> %s', (from, to) => {
      expect(canTransition(from, to)).toBe(false);
    });
  });

  describe('assertTransition', () => {
    it.each(ALLOWED_TRANSITIONS)('does not throw for %s -> %s', (from, to) => {
      expect(() => assertTransition(from, to)).not.toThrow();
    });

    it.each(FORBIDDEN_TRANSITIONS)(
      'throws InvalidStateTransitionError for %s -> %s',
      (from, to) => {
        let caught: unknown;
        try {
          assertTransition(from, to);
        } catch (err) {
          caught = err;
        }

        expect(caught).toBeInstanceOf(DomainError);
        expect(caught).toBeInstanceOf(InvalidStateTransitionError);
        expect((caught as InvalidStateTransitionError).code).toBe(
          'INVALID_STATE_TRANSITION',
        );
        expect((caught as InvalidStateTransitionError).kind).toBe(
          'BUSINESS_RULE',
        );
        expect((caught as InvalidStateTransitionError).details).toEqual({
          from,
          to,
        });
      },
    );
  });

  describe('isFinal', () => {
    it.each(FINAL_STATE_CASES)('returns %s -> %s', (state, expected) => {
      expect(isFinal(state)).toBe(expected);
    });
  });
});
