import { Money } from '../../../common/domain/money';

export const AGENT_COMMISSION_RATE = '40';

export function calculateAgentCommission(
  serviceFee: Money,
  hasAgent: boolean,
): Money {
  if (!hasAgent || serviceFee.isZero()) return Money.zero();
  return serviceFee.percentage(AGENT_COMMISSION_RATE);
}
