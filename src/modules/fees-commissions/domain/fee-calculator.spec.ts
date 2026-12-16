import { Money } from '../../../common/domain/money';
import { FeeCalculator, FeeRule } from './fee-calculator';

describe('FeeCalculator', () => {
  const electricity: FeeRule = { kind: 'FIXED', amount: Money.of('2.50') };
  const mobileTopUp: FeeRule = {
    kind: 'PERCENT_WITH_MIN',
    ratePercent: '1.5',
    minimum: Money.of('1.00'),
  };
  const internet: FeeRule = {
    kind: 'TIERED_FLAT',
    tiers: [
      { upToInclusive: Money.of('200.00'), fee: Money.of('2.00') },
      { upToInclusive: null, fee: Money.of('4.00') },
    ],
  };

  it('charges a fixed 2.50 EGP for electricity/water (FR-16)', () => {
    const quote = FeeCalculator.quote(Money.of('350.00'), electricity, false);

    expect(quote.fee.toString()).toBe('2.50');
    expect(quote.total.toString()).toBe('352.50');
    expect(quote.promotionApplied).toBe(false);
  });

  it('charges 1.5% for mobile top-up above the minimum (200.00 -> 3.00)', () => {
    const quote = FeeCalculator.quote(Money.of('200.00'), mobileTopUp, false);

    expect(quote.fee.toString()).toBe('3.00');
    expect(quote.total.toString()).toBe('203.00');
  });

  it('applies the mobile top-up minimum fee (50.00 * 1.5% = 0.75 -> 1.00)', () => {
    const quote = FeeCalculator.quote(Money.of('50.00'), mobileTopUp, false);

    expect(quote.fee.toString()).toBe('1.00');
    expect(quote.total.toString()).toBe('51.00');
  });

  it('applies internet tiered flat fees at boundaries', () => {
    expect(
      FeeCalculator.quote(Money.of('150.00'), internet, false).fee.toString(),
    ).toBe('2.00');
    expect(
      FeeCalculator.quote(Money.of('200.00'), internet, false).fee.toString(),
    ).toBe('2.00');
    expect(
      FeeCalculator.quote(Money.of('200.01'), internet, false).fee.toString(),
    ).toBe('4.00');
    expect(
      FeeCalculator.quote(Money.of('250.00'), internet, false).fee.toString(),
    ).toBe('4.00');
  });

  it('waives the fee when a promotion is active (US-23)', () => {
    const quote = FeeCalculator.quote(Money.of('350.00'), electricity, true);

    expect(quote.fee.toString()).toBe('0.00');
    expect(quote.total.toString()).toBe('350.00');
    expect(quote.promotionApplied).toBe(true);
  });

  it('keeps calculation exact (no floating point drift)', () => {
    const rule: FeeRule = {
      kind: 'PERCENT_WITH_MIN',
      ratePercent: '1.5',
      minimum: Money.of('0.00'),
    };

    expect(
      FeeCalculator.quote(Money.of('0.10'), rule, false).fee.toString(),
    ).toBe('0.00');
    expect(
      FeeCalculator.quote(Money.of('19.99'), rule, false).fee.toString(),
    ).toBe('0.30');
  });
});
