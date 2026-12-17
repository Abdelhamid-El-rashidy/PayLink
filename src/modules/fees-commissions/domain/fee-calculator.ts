import { Money } from '../../../common/domain/money';
import { FEE_RULE_STRATEGIES } from './fee-strategy';

export type FixedFeeRule = {
  kind: 'FIXED';
  amount: Money;
};

export type PercentWithMinFeeRule = {
  kind: 'PERCENT_WITH_MIN';
  ratePercent: string;
  minimum: Money;
};

export type TieredFlatFeeRule = {
  kind: 'TIERED_FLAT';
  tiers: ReadonlyArray<{ upToInclusive: Money | null; fee: Money }>;
};

export type FeeRule = FixedFeeRule | PercentWithMinFeeRule | TieredFlatFeeRule;

export interface FeeQuote {
  billAmount: Money;
  fee: Money;
  total: Money;
  promotionApplied: boolean;
}

export class FeeCalculator {
  static quote(
    billAmount: Money,
    rule: FeeRule,
    promoActive: boolean,
  ): FeeQuote {
    if (promoActive) {
      return {
        billAmount,
        fee: Money.zero(),
        total: billAmount,
        promotionApplied: true,
      };
    }

    const fee = FeeCalculator.calculate(billAmount, rule);
    return {
      billAmount,
      fee,
      total: billAmount.add(fee),
      promotionApplied: false,
    };
  }

  static calculate(billAmount: Money, rule: FeeRule): Money {
    return FEE_RULE_STRATEGIES[rule.kind].calculate(billAmount, rule);
  }
}
