import { Money } from '../../../common/domain/money';
import { FEE_RULE_STRATEGIES } from './fee-strategy';

describe('fee rule strategies', () => {
  it('registers one strategy per fee rule kind', () => {
    expect(Object.keys(FEE_RULE_STRATEGIES).sort()).toEqual([
      'FIXED',
      'PERCENT_WITH_MIN',
      'TIERED_FLAT',
    ]);
  });

  it('delegates percentage calculation to the registered strategy', () => {
    const fee = FEE_RULE_STRATEGIES.PERCENT_WITH_MIN.calculate(
      Money.of('200.00'),
      {
        kind: 'PERCENT_WITH_MIN',
        ratePercent: '1.5',
        minimum: Money.of('1.00'),
      },
    );
    expect(fee.toString()).toBe('3.00');
  });
});
