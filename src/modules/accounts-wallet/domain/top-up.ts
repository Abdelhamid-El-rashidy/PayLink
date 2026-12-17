import {
  AmountOutOfRangeError,
  DailyLimitExceededError,
} from '../../../common/domain/errors';
import { Money } from '../../../common/domain/money';

/** Single top-up bounds from US-6/US-7; daily limits come from the configurable LimitsConfig. */
export const TOP_UP_MIN = Money.of('5.00');
export const TOP_UP_MAX = Money.of('10000.00');

/** Confirmed key lifetime: a key replays its original result for 24 hours. */
export const TOP_UP_KEY_TTL_MS = 24 * 60 * 60 * 1000;

export type TopUpChannel = 'CARD' | 'AGENT_CASH';

/** Stable request identity for idempotency conflict detection (CONVENTIONS §6). */
export function topUpFingerprint(input: {
  amount: Money;
  channel: TopUpChannel;
}): string {
  return `${input.channel}:${input.amount.toString()}`;
}

export function assertTopUpAmount(
  amount: Money,
  dailyLimit: Money,
  usedToday: Money,
): void {
  if (amount.lt(TOP_UP_MIN) || amount.gt(TOP_UP_MAX)) {
    throw new AmountOutOfRangeError(
      TOP_UP_MIN.toString(),
      TOP_UP_MAX.toString(),
      amount.toString(),
    );
  }
  if (usedToday.add(amount).gt(dailyLimit)) {
    throw new DailyLimitExceededError(
      dailyLimit.toString(),
      usedToday.toString(),
      amount.toString(),
    );
  }
}

/** Simulated card: a deterministic token lets tests exercise the declined path. */
export function cardApproved(cardToken: string): boolean {
  const token = (cardToken ?? '').trim().toUpperCase();
  return token.length > 0 && token !== 'DECLINE' && !token.endsWith('0002');
}

export function isValidIdempotencyKey(key: string): boolean {
  return typeof key === 'string' && key.trim().length > 0 && key.length <= 200;
}
