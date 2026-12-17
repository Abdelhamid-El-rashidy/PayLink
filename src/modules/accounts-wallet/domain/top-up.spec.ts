import { Money } from '../../../common/domain/money';
import {
  TOP_UP_KEY_TTL_MS,
  TOP_UP_MAX,
  TOP_UP_MIN,
  assertTopUpAmount,
  cardApproved,
  isValidIdempotencyKey,
  topUpFingerprint,
} from './top-up';

describe('top-up policy', () => {
  it('uses the configured single top-up range', () => {
    expect(TOP_UP_MIN.toString()).toBe('5.00');
    expect(TOP_UP_MAX.toString()).toBe('10000.00');
  });

  it('accepts amounts inside the range including both boundaries', () => {
    expect(() =>
      assertTopUpAmount(
        Money.of(TOP_UP_MIN.toString()),
        Money.of('5.00'),
        Money.zero(),
      ),
    ).not.toThrow();
    expect(() =>
      assertTopUpAmount(
        Money.of(TOP_UP_MAX.toString()),
        Money.of('10000.00'),
        Money.zero(),
      ),
    ).not.toThrow();
  });

  it('rejects amounts below or above the single top-up range', () => {
    expect(() =>
      assertTopUpAmount(Money.of('4.99'), Money.of('5000.00'), Money.zero()),
    ).toThrow(
      expect.objectContaining({
        code: 'AMOUNT_OUT_OF_RANGE',
        details: { min: '5.00', max: '10000.00', actual: '4.99' },
      }),
    );
    expect(() =>
      assertTopUpAmount(
        Money.of('10000.01'),
        Money.of('30000.00'),
        Money.zero(),
      ),
    ).toThrow(expect.objectContaining({ code: 'AMOUNT_OUT_OF_RANGE' }));
  });

  it('allows a top-up exactly up to the remaining daily allowance', () => {
    expect(() =>
      assertTopUpAmount(
        Money.of('2000.00'),
        Money.of('5000.00'),
        Money.of('3000.00'),
      ),
    ).not.toThrow();
  });

  it('rejects a top-up that exceeds the remaining daily allowance', () => {
    expect(() =>
      assertTopUpAmount(
        Money.of('2000.01'),
        Money.of('5000.00'),
        Money.of('3000.00'),
      ),
    ).toThrow(
      expect.objectContaining({
        code: 'DAILY_LIMIT_EXCEEDED',
        details: { limit: '5000.00', used: '3000.00', attempted: '2000.01' },
      }),
    );
  });

  it('declines only the deterministic test card tokens', () => {
    expect(cardApproved('4242424242424242')).toBe(true);
    expect(cardApproved('4000000000000002')).toBe(false);
    expect(cardApproved('decline')).toBe(false);
    expect(cardApproved('  DECLINE  ')).toBe(false);
    expect(cardApproved('')).toBe(false);
  });

  it('requires a usable idempotency key', () => {
    expect(isValidIdempotencyKey('topup-123')).toBe(true);
    expect(isValidIdempotencyKey('   ')).toBe(false);
    expect(isValidIdempotencyKey('')).toBe(false);
  });

  it('keeps an idempotency key valid for 24 hours', () => {
    expect(TOP_UP_KEY_TTL_MS).toBe(24 * 60 * 60 * 1000);
  });

  it('fingerprints amount and channel for conflict detection', () => {
    const request = { amount: Money.of('500.00'), channel: 'CARD' as const };
    expect(topUpFingerprint(request)).toBe('CARD:500.00');
    expect(
      topUpFingerprint({ ...request, amount: Money.of('501.00') }),
    ).not.toBe(topUpFingerprint(request));
    expect(topUpFingerprint({ ...request, channel: 'AGENT_CASH' })).not.toBe(
      topUpFingerprint(request),
    );
  });
});
