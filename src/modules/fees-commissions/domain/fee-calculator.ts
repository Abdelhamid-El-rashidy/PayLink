import { Money } from '../../../common/domain/money';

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
    switch (rule.kind) {
      case 'FIXED':
        return rule.amount;
      case 'PERCENT_WITH_MIN':
        return Money.max(billAmount.percentage(rule.ratePercent), rule.minimum);
      case 'TIERED_FLAT':
        return FeeCalculator.tiered(billAmount, rule);
    }
  }

  private static tiered(billAmount: Money, rule: TieredFlatFeeRule): Money {
    const ordered = [...rule.tiers].sort((a, b) => {
      if (a.upToInclusive === null) return 1;
      if (b.upToInclusive === null) return -1;
      return a.upToInclusive.compareTo(b.upToInclusive);
    });

    for (const tier of ordered) {
      if (tier.upToInclusive === null || billAmount.lte(tier.upToInclusive)) {
        return tier.fee;
      }
    }

    return ordered[ordered.length - 1].fee;
  }
}
