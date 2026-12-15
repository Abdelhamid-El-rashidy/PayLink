import { isPromotionActive } from './promotion';

describe('isPromotionActive', () => {
  const promo = {
    billerId: 'biller-1',
    startDate: '2026-12-01',
    endDate: '2026-12-07',
    active: true,
  };

  it('is active within the configured Cairo-date window (US-23)', () => {
    expect(
      isPromotionActive(promo, 'biller-1', new Date('2026-12-03T10:00:00Z')),
    ).toBe(true);
    expect(
      isPromotionActive(promo, 'biller-1', new Date('2026-12-01T00:00:00Z')),
    ).toBe(true);
    expect(
      isPromotionActive(promo, 'biller-1', new Date('2026-12-07T20:00:00Z')),
    ).toBe(true);
  });

  it('is inactive outside the window', () => {
    expect(
      isPromotionActive(promo, 'biller-1', new Date('2026-11-30T21:59:59Z')),
    ).toBe(false);
    expect(
      isPromotionActive(promo, 'biller-1', new Date('2026-12-08T00:00:00Z')),
    ).toBe(false);
  });

  it('uses Cairo calendar day at boundaries', () => {
    expect(
      isPromotionActive(promo, 'biller-1', new Date('2026-12-07T21:59:59Z')),
    ).toBe(true);
    expect(
      isPromotionActive(promo, 'biller-1', new Date('2026-12-07T22:00:00Z')),
    ).toBe(false);
  });

  it('is independent per biller and requires active flag', () => {
    expect(
      isPromotionActive(promo, 'biller-2', new Date('2026-12-03T10:00:00Z')),
    ).toBe(false);
    expect(
      isPromotionActive(
        { ...promo, active: false },
        'biller-1',
        new Date('2026-12-03T10:00:00Z'),
      ),
    ).toBe(false);
    expect(
      isPromotionActive(null, 'biller-1', new Date('2026-12-03T10:00:00Z')),
    ).toBe(false);
  });
});
