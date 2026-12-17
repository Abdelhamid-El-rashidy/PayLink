import { BadRequestError } from '../../../common/domain/errors';
import { Money } from '../../../common/domain/money';
import { assertUniqueFieldKeys, assertValidAmountRange } from './biller';

describe('biller catalog invariants', () => {
  it('accepts min <= max and rejects min > max', () => {
    expect(() =>
      assertValidAmountRange(Money.of('10.00'), Money.of('20.00')),
    ).not.toThrow();
    expect(() =>
      assertValidAmountRange(Money.of('20.00'), Money.of('10.00')),
    ).toThrow(
      new BadRequestError(
        'minAmount must be <= maxAmount',
        'INVALID_SERVICE_AMOUNT_RANGE',
      ),
    );
  });

  it('rejects duplicate service field keys', () => {
    expect(() =>
      assertUniqueFieldKeys([{ key: 'meter' }, { key: 'meter' }]),
    ).toThrow(
      new BadRequestError('Duplicate field key: meter', 'DUPLICATE_FIELD_KEY'),
    );
  });

  it('accepts unique service field keys', () => {
    expect(() =>
      assertUniqueFieldKeys([{ key: 'meter' }, { key: 'phone' }]),
    ).not.toThrow();
  });
});
