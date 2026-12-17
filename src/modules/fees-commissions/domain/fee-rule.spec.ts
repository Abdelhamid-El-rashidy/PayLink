import { BadRequestError } from '../../../common/domain/errors';
import { Money } from '../../../common/domain/money';
import { parseFeeRule } from './fee-rule';

describe('parseFeeRule', () => {
  it('parses a fixed rule', () => {
    const rule = parseFeeRule({ kind: 'FIXED', amount: '2.50' });
    expect(rule).toEqual({ kind: 'FIXED', amount: Money.of('2.50') });
  });

  it('parses a tiered rule with a null upper bound', () => {
    const rule = parseFeeRule({
      kind: 'TIERED_FLAT',
      tiers: [
        { upToInclusive: '200.00', fee: '2.00' },
        { upToInclusive: null, fee: '4.00' },
      ],
    });
    expect(rule.kind).toBe('TIERED_FLAT');
  });

  it('rejects unknown kinds and malformed money', () => {
    expect(() => parseFeeRule({ kind: 'UNKNOWN' })).toThrow(BadRequestError);
    expect(() => parseFeeRule({ kind: 'FIXED', amount: '2.505' })).toThrow(
      BadRequestError,
    );
  });
});
