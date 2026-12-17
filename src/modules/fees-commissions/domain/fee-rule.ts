import { BadRequestError } from '../../../common/domain/errors';
import { Money } from '../../../common/domain/money';
import { FeeRule } from './fee-calculator';

const MONEY_PATTERN = /^\d+(\.\d{1,2})?$/;
const PERCENT_PATTERN = /^\d+(\.\d{1,2})?$/;

function money(value: unknown, field: string): Money {
  if (typeof value !== 'string' || !MONEY_PATTERN.test(value)) {
    throw new BadRequestError(
      `${field} must be a non-negative money string`,
      'INVALID_FEE_RULE',
    );
  }
  return Money.of(value);
}

function percent(value: unknown): string {
  if (typeof value !== 'string' || !PERCENT_PATTERN.test(value)) {
    throw new BadRequestError(
      'ratePercent must be a non-negative percentage string',
      'INVALID_FEE_RULE',
    );
  }
  return value;
}

export function parseFeeRule(value: unknown): FeeRule {
  if (typeof value !== 'object' || value === null) {
    throw new BadRequestError('rule must be an object', 'INVALID_FEE_RULE');
  }
  const input = value as Record<string, unknown>;

  if (input.kind === 'FIXED') {
    return { kind: 'FIXED', amount: money(input.amount, 'amount') };
  }

  if (input.kind === 'PERCENT_WITH_MIN') {
    return {
      kind: 'PERCENT_WITH_MIN',
      ratePercent: percent(input.ratePercent),
      minimum: money(input.minimum, 'minimum'),
    };
  }

  if (input.kind === 'TIERED_FLAT') {
    if (!Array.isArray(input.tiers) || input.tiers.length === 0) {
      throw new BadRequestError(
        'TIERED_FLAT requires at least one tier',
        'INVALID_FEE_RULE',
      );
    }
    const tiers = input.tiers.map((raw) => {
      if (typeof raw !== 'object' || raw === null) {
        throw new BadRequestError('tier must be an object', 'INVALID_FEE_RULE');
      }
      const tier = raw as Record<string, unknown>;
      const upToInclusive =
        tier.upToInclusive === null
          ? null
          : money(tier.upToInclusive, 'upToInclusive');
      return { upToInclusive, fee: money(tier.fee, 'fee') };
    });
    return { kind: 'TIERED_FLAT', tiers };
  }

  throw new BadRequestError('unknown fee rule kind', 'INVALID_FEE_RULE');
}
