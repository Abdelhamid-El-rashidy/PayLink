import { Money } from '../../../common/domain/money';
import { FeeConfigStore } from './fee-config.store';
import { FeePolicyService } from './fee-policy.service';

describe('FeePolicyService', () => {
  it('applies promotion from store and returns a fee quote', async () => {
    const store: FeeConfigStore = {
      getRuleFor: jest
        .fn()
        .mockResolvedValue({ kind: 'FIXED', amount: Money.of('2.50') }),
      getPromotion: jest.fn().mockResolvedValue({
        billerId: 'biller-1',
        startDate: '2026-12-01',
        endDate: '2026-12-07',
        active: true,
      }),
      setRule: jest.fn(),
      setPromotion: jest.fn(),
      listRules: jest.fn().mockResolvedValue([]),
      listPromotions: jest.fn().mockResolvedValue([]),
    };
    const service = new FeePolicyService(store);

    const quote = await service.quote({
      billerId: 'biller-1',
      serviceType: 'ELECTRICITY',
      billAmount: Money.of('350.00'),
      now: new Date('2026-12-03T10:00:00Z'),
    });

    expect(quote.fee.toString()).toBe('0.00');
    expect(quote.total.toString()).toBe('350.00');
    expect(quote.promotionApplied).toBe(true);
  });

  it('uses the configured rule when no promotion is active', async () => {
    const store: FeeConfigStore = {
      getRuleFor: jest.fn().mockResolvedValue({
        kind: 'PERCENT_WITH_MIN',
        ratePercent: '1.5',
        minimum: Money.of('1.00'),
      }),
      getPromotion: jest.fn().mockResolvedValue(null),
      setRule: jest.fn(),
      setPromotion: jest.fn(),
      listRules: jest.fn().mockResolvedValue([]),
      listPromotions: jest.fn().mockResolvedValue([]),
    };
    const service = new FeePolicyService(store);

    const quote = await service.quote({
      billerId: 'biller-2',
      serviceType: 'MOBILE_TOPUP',
      billAmount: Money.of('200.00'),
      now: new Date('2026-12-10T10:00:00Z'),
    });

    expect(quote.fee.toString()).toBe('3.00');
    expect(quote.total.toString()).toBe('203.00');
    expect(quote.promotionApplied).toBe(false);
  });
});
