import { InvalidMoneyError } from './errors';
import { Money } from './money';

describe('Money', () => {
  describe('construction', () => {
    it('parses decimal strings with up to 2 decimals', () => {
      expect(Money.of('352.50').toString()).toBe('352.50');
      expect(Money.of('5').toString()).toBe('5.00');
      expect(Money.of('0.1').toString()).toBe('0.10');
    });

    it('accepts safe integers', () => {
      expect(Money.of(5000).toString()).toBe('5000.00');
    });

    it.each(['1.005', '1,5', 'abc', '', ' 1.00', '1e3', '--1', '.5'])(
      'rejects invalid string %p',
      (bad) => {
        expect(() => Money.of(bad)).toThrow(InvalidMoneyError);
      },
    );

    it('rejects fractional JS numbers (no floating point in money)', () => {
      expect(() => Money.of(0.1)).toThrow(InvalidMoneyError);
      expect(() => Money.of(NaN)).toThrow(InvalidMoneyError);
    });

    it('rejects non string/number input', () => {
      expect(() => Money.of(undefined as unknown as string)).toThrow(
        InvalidMoneyError,
      );
      expect(() => Money.of(null as unknown as string)).toThrow(
        InvalidMoneyError,
      );
    });

    it('returns the same instance when given a Money', () => {
      const m = Money.of('1.00');
      expect(Money.of(m)).toBe(m);
    });

    it('converts to and from piasters (ElectroCo v2)', () => {
      expect(Money.fromPiasters(35050).toString()).toBe('350.50');
      expect(Money.of('350.50').toPiasters()).toBe(35050);
      expect(() => Money.fromPiasters(1.5)).toThrow(InvalidMoneyError);
    });
  });

  describe('arithmetic is exact', () => {
    it('0.10 + 0.20 equals 0.30 (the classic float trap)', () => {
      expect(
        Money.of('0.10').add(Money.of('0.20')).equals(Money.of('0.30')),
      ).toBe(true);
    });

    it('adds fee to bill: 350.00 + 2.50 = 352.50', () => {
      expect(Money.of('350.00').add(Money.of('2.50')).toString()).toBe(
        '352.50',
      );
    });

    it('subtracts', () => {
      expect(Money.of('1000.00').subtract(Money.of('352.50')).toString()).toBe(
        '647.50',
      );
    });

    it('sums a list and sums an empty list to zero', () => {
      expect(
        Money.sum([
          Money.of('1.10'),
          Money.of('2.20'),
          Money.of('3.30'),
        ]).toString(),
      ).toBe('6.60');
      expect(Money.sum([]).toString()).toBe('0.00');
    });

    it('never prints negative zero', () => {
      expect(Money.of('1.00').subtract(Money.of('1.00')).toString()).toBe(
        '0.00',
      );
      expect(Money.zero().multiply('-1').toString()).toBe('0.00');
    });
  });

  describe('percentage and multiply (fee rules)', () => {
    it('mobile top-up fee: 1.5% of 200.00 = 3.00', () => {
      expect(Money.of('200.00').percentage('1.5').toString()).toBe('3.00');
    });

    it('mobile top-up fee: 1.5% of 50.00 = 0.75 (minimum fee is applied by the fee module)', () => {
      expect(Money.of('50.00').percentage('1.5').toString()).toBe('0.75');
    });

    it('agent commission: 40% of 2.50 = 1.00', () => {
      expect(Money.of('2.50').percentage('40').toString()).toBe('1.00');
    });

    it('rounds HALF_UP to 2 decimals', () => {
      expect(Money.of('0.05').percentage('50').toString()).toBe('0.03'); // 0.025 -> 0.03
      expect(Money.of('0.01').multiply('0.5').toString()).toBe('0.01'); // 0.005 -> 0.01
      expect(Money.of('0.01').multiply('0.4').toString()).toBe('0.00'); // 0.004 -> 0.00
    });

    it('rejects malformed factors', () => {
      expect(() => Money.of('1.00').multiply('abc')).toThrow(InvalidMoneyError);
      expect(() => Money.of('1.00').percentage('1e2')).toThrow(
        InvalidMoneyError,
      );
    });
  });

  describe('comparison', () => {
    const a = Money.of('5.00');
    const b = Money.of('10.00');

    it('compares', () => {
      expect(a.lt(b)).toBe(true);
      expect(a.lte(a)).toBe(true);
      expect(b.gt(a)).toBe(true);
      expect(b.gte(b)).toBe(true);
      expect(a.equals(Money.of('5'))).toBe(true);
      expect(a.compareTo(b)).toBeLessThan(0);
    });

    it('min and max', () => {
      expect(Money.min(a, b)).toBe(a);
      expect(Money.max(a, b)).toBe(b);
    });

    it('sign helpers', () => {
      expect(Money.zero().isZero()).toBe(true);
      expect(a.isPositive()).toBe(true);
      expect(Money.of('-1.00').isNegative()).toBe(true);
      expect(a.isNegative()).toBe(false);
    });
  });

  it('serialises to a string in JSON (never a JS number)', () => {
    expect(JSON.stringify({ total: Money.of('352.5') })).toBe(
      '{"total":"352.50"}',
    );
  });
});
