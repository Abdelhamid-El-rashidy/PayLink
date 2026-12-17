import { BadRequestError } from '../../../common/domain/errors';
import { Money } from '../../../common/domain/money';
import type { FeeRule, TieredFlatFeeRule } from './fee-calculator';

export interface FeeRuleStrategy {
  calculate(billAmount: Money, rule: FeeRule): Money;
}

function fixedStrategy(_billAmount: Money, rule: FeeRule): Money {
  if (rule.kind !== 'FIXED') {
    throw new BadRequestError('expected FIXED fee rule', 'INVALID_FEE_RULE');
  }
  return rule.amount;
}

function percentWithMinStrategy(billAmount: Money, rule: FeeRule): Money {
  if (rule.kind !== 'PERCENT_WITH_MIN') {
    throw new BadRequestError(
      'expected PERCENT_WITH_MIN fee rule',
      'INVALID_FEE_RULE',
    );
  }
  return Money.max(billAmount.percentage(rule.ratePercent), rule.minimum);
}

function tieredStrategy(billAmount: Money, rule: FeeRule): Money {
  if (rule.kind !== 'TIERED_FLAT') {
    throw new BadRequestError(
      'expected TIERED_FLAT fee rule',
      'INVALID_FEE_RULE',
    );
  }
  return calculateTiered(billAmount, rule);
}

export function calculateTiered(
  billAmount: Money,
  rule: TieredFlatFeeRule,
): Money {
  const ordered = [...rule.tiers].sort((a, b) => {
    if (a.upToInclusive === null) return 1;
    if (b.upToInclusive === null) return -1;
    return a.upToInclusive.compareTo(b.upToInclusive);
  });
  if (ordered.length === 0) {
    throw new BadRequestError(
      'TIERED_FLAT requires at least one tier',
      'INVALID_FEE_RULE',
    );
  }
  for (const tier of ordered) {
    if (tier.upToInclusive === null || billAmount.lte(tier.upToInclusive)) {
      return tier.fee;
    }
  }
  return ordered[ordered.length - 1].fee;
}

export const FEE_RULE_STRATEGIES: Readonly<
  Record<FeeRule['kind'], FeeRuleStrategy>
> = {
  FIXED: { calculate: fixedStrategy },
  PERCENT_WITH_MIN: { calculate: percentWithMinStrategy },
  TIERED_FLAT: { calculate: tieredStrategy },
};
