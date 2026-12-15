import { Money } from '../../../common/domain/money';
import { calculateAgentCommission } from './commission';

describe('calculateAgentCommission', () => {
  it('credits 40% of service fee for agent-assisted payment (FR-17)', () => {
    expect(calculateAgentCommission(Money.of('2.50'), true).toString()).toBe(
      '1.00',
    );
    expect(calculateAgentCommission(Money.of('3.00'), true).toString()).toBe(
      '1.20',
    );
  });

  it('returns zero when there is no agent or no fee', () => {
    expect(calculateAgentCommission(Money.of('2.50'), false).toString()).toBe(
      '0.00',
    );
    expect(calculateAgentCommission(Money.of('0.00'), true).toString()).toBe(
      '0.00',
    );
  });
});
