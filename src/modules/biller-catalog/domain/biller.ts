import { BadRequestError } from '../../../common/domain/errors';
import { Money } from '../../../common/domain/money';

export function assertValidAmountRange(min: Money, max: Money): void {
  if (min.gt(max)) {
    throw new BadRequestError(
      'minAmount must be <= maxAmount',
      'INVALID_SERVICE_AMOUNT_RANGE',
    );
  }
}

export function assertUniqueFieldKeys(
  fields: ReadonlyArray<{ key: string }>,
): void {
  const seen = new Set<string>();
  for (const field of fields) {
    if (seen.has(field.key)) {
      throw new BadRequestError(
        `Duplicate field key: ${field.key}`,
        'DUPLICATE_FIELD_KEY',
      );
    }
    seen.add(field.key);
  }
}
