import { Injectable } from '@nestjs/common';
import { cairoDateKey } from '../../../common/domain/cairo-time';
import { FeeCalculator, FeeQuote } from '../domain/fee-calculator';
import { isPromotionActive } from '../domain/promotion';
import { FeeConfigStore } from './fee-config.store';
import { FeePolicy, FeeQuoteInput } from './fee-policy.port';

@Injectable()
export class FeePolicyService extends FeePolicy {
  constructor(private readonly store: FeeConfigStore) {
    super();
  }

  async quote(input: FeeQuoteInput): Promise<FeeQuote> {
    const [rule, promotion] = await Promise.all([
      this.store.getRuleFor(input.serviceType, input.billerId),
      this.store.getPromotion(input.billerId, cairoDateKey(input.now)),
    ]);

    const promoActive = isPromotionActive(promotion, input.billerId, input.now);
    return FeeCalculator.quote(input.billAmount, rule, promoActive);
  }
}
