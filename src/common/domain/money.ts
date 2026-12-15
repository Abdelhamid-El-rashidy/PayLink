import Decimal from 'decimal.js';
import { InvalidMoneyError } from './errors';

// Isolated Decimal constructor: exact arithmetic, one rounding mode for the whole project.
const Dec = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

const MONEY_PATTERN = /^-?\d+(\.\d{1,2})?$/;
const FACTOR_PATTERN = /^-?\d+(\.\d+)?$/;

/**
 * Immutable EGP amount with exactly 2 decimal places (piaster precision).
 *
 * Rules (project-wide, see docs/CONVENTIONS.md):
 *  - never use JS `number` arithmetic for money;
 *  - `Money.of` accepts strings with at most 2 decimals, or safe integers - never fractional numbers;
 *  - rounding only happens in `multiply` / `percentage`, always HALF_UP to 2 dp;
 *  - JSON and DB representation is the string form, e.g. "352.50".
 */
export class Money {
  static readonly CURRENCY = 'EGP';

  private constructor(private readonly amount: Decimal) {}

  static zero(): Money {
    return new Money(new Dec(0));
  }

  static of(input: string | number | Money): Money {
    if (input instanceof Money) return input;
    if (typeof input === 'number') {
      if (!Number.isSafeInteger(input)) {
        throw new InvalidMoneyError(
          'Money must be a string like "10.50" (fractional numbers are not allowed)',
        );
      }
      return new Money(new Dec(input));
    }
    if (typeof input !== 'string' || !MONEY_PATTERN.test(input)) {
      throw new InvalidMoneyError(
        'Money must be a decimal string with at most 2 decimal places',
      );
    }
    return new Money(new Dec(input));
  }

  /** ElectroCo API v2 uses piasters (integers). Conversion belongs to that adapter only. */
  static fromPiasters(piasters: number): Money {
    if (!Number.isSafeInteger(piasters)) {
      throw new InvalidMoneyError('Piasters must be an integer');
    }
    return new Money(new Dec(piasters).div(100));
  }

  static sum(items: Money[]): Money {
    return items.reduce((acc, m) => acc.add(m), Money.zero());
  }
  static min(a: Money, b: Money): Money {
    return a.lte(b) ? a : b;
  }
  static max(a: Money, b: Money): Money {
    return a.gte(b) ? a : b;
  }

  add(other: Money): Money {
    return new Money(this.amount.plus(other.amount));
  }
  subtract(other: Money): Money {
    return new Money(this.amount.minus(other.amount));
  }

  /** this * factor, rounded HALF_UP to 2 dp. `factor` is a decimal string, e.g. "0.4". */
  multiply(factor: string): Money {
    if (!FACTOR_PATTERN.test(factor))
      throw new InvalidMoneyError('Invalid multiplication factor');
    return new Money(
      this.amount.times(new Dec(factor)).toDecimalPlaces(2, Dec.ROUND_HALF_UP),
    );
  }

  /** `ratePercent` is a decimal string: "1.5" means 1.5%. Result rounded HALF_UP to 2 dp. */
  percentage(ratePercent: string): Money {
    if (!FACTOR_PATTERN.test(ratePercent))
      throw new InvalidMoneyError('Invalid percentage');
    return new Money(
      this.amount
        .times(new Dec(ratePercent))
        .div(100)
        .toDecimalPlaces(2, Dec.ROUND_HALF_UP),
    );
  }

  compareTo(other: Money): number {
    return this.amount.cmp(other.amount);
  }
  equals(other: Money): boolean {
    return this.compareTo(other) === 0;
  }
  gt(other: Money): boolean {
    return this.compareTo(other) > 0;
  }
  gte(other: Money): boolean {
    return this.compareTo(other) >= 0;
  }
  lt(other: Money): boolean {
    return this.compareTo(other) < 0;
  }
  lte(other: Money): boolean {
    return this.compareTo(other) <= 0;
  }
  isZero(): boolean {
    return this.amount.isZero();
  }
  isPositive(): boolean {
    return this.amount.gt(0);
  }
  isNegative(): boolean {
    return this.amount.lt(0);
  }

  toPiasters(): number {
    return this.amount.times(100).toNumber();
  }

  /** Always 2 decimal places, never "-0.00". */
  toString(): string {
    return this.amount.isZero() ? '0.00' : this.amount.toFixed(2);
  }
  toJSON(): string {
    return this.toString();
  }
}
