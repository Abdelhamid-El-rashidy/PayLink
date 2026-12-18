import { Money } from '../../../common/domain/money';
import { PaymentStateName } from '../../../common/ports/payment.ports';
import {
  detectDifferences,
  ReconciliationPayment,
} from './difference-detector';

const now = new Date('2026-12-18T01:30:00.000Z');
const options = { now, unknownGraceMs: 60 * 60000 };

function payment(
  paymentRef: string,
  state: PaymentStateName,
  amount = '350.00',
  sentToBillerAt?: Date,
): ReconciliationPayment {
  return { paymentRef, state, billAmount: Money.of(amount), sentToBillerAt };
}

function record(paymentRef: string, amount = '350.00') {
  return { paymentRef, amount: Money.of(amount) };
}

describe('detectDifferences', () => {
  it('matches completed payments listed with the same amount', () => {
    const result = detectDifferences(
      [payment('A', 'COMPLETED')],
      [record('A')],
      options,
    );
    expect(result.matched).toEqual(['A']);
    expect(result.differences).toEqual([]);
    expect(result.resolutions).toEqual([]);
  });

  it('flags a completed payment missing from the settlement file as PAYLINK_ONLY', () => {
    const result = detectDifferences([payment('A', 'COMPLETED')], [], options);
    expect(result.differences).toHaveLength(1);
    expect(result.differences[0]).toMatchObject({
      paymentRef: 'A',
      type: 'PAYLINK_ONLY',
    });
  });

  it('flags a different amount as AMOUNT_MISMATCH', () => {
    const result = detectDifferences(
      [payment('A', 'COMPLETED', '350.00')],
      [record('A', '340.00')],
      options,
    );
    expect(result.differences[0]).toMatchObject({ type: 'AMOUNT_MISMATCH' });
    expect(result.matched).toEqual([]);
  });

  it('flags a failed payment listed by the biller as BILLER_ONLY (hard case 7)', () => {
    const result = detectDifferences(
      [payment('A', 'FAILED')],
      [record('A')],
      options,
    );
    expect(result.differences[0]).toMatchObject({
      paymentRef: 'A',
      type: 'BILLER_ONLY',
      paylinkState: 'FAILED',
    });
    expect(result.resolutions).toEqual([]);
  });

  it('flags refunded and rejected payments listed by the biller as BILLER_ONLY', () => {
    const result = detectDifferences(
      [payment('A', 'REFUNDED'), payment('B', 'REJECTED')],
      [record('A'), record('B')],
      options,
    );
    expect(result.differences.map((item) => item.type)).toEqual([
      'BILLER_ONLY',
      'BILLER_ONLY',
    ]);
  });

  it('does not flag failed payments the biller never saw', () => {
    const result = detectDifferences([payment('A', 'FAILED')], [], options);
    expect(result.differences).toEqual([]);
  });

  it('completes an unknown payment found in the settlement file', () => {
    const result = detectDifferences(
      [payment('A', 'UNKNOWN')],
      [record('A')],
      options,
    );
    expect(result.resolutions).toEqual([
      { paymentRef: 'A', action: 'COMPLETE' },
    ]);
    expect(result.matched).toEqual(['A']);
  });

  it('completes an unknown payment and flags a differing amount', () => {
    const result = detectDifferences(
      [payment('A', 'UNKNOWN')],
      [record('A', '1.00')],
      options,
    );
    expect(result.resolutions).toEqual([
      { paymentRef: 'A', action: 'COMPLETE' },
    ]);
    expect(result.differences[0]).toMatchObject({ type: 'AMOUNT_MISMATCH' });
  });

  it('fails an unknown payment absent from the file once the grace period passed', () => {
    const sentAt = new Date(now.getTime() - 2 * 60 * 60000);
    const result = detectDifferences(
      [payment('A', 'UNKNOWN', '350.00', sentAt)],
      [],
      options,
    );
    expect(result.resolutions).toEqual([{ paymentRef: 'A', action: 'FAIL' }]);
  });

  it('leaves a recent unknown payment absent from the file untouched', () => {
    const sentAt = new Date(now.getTime() - 10 * 60000);
    const result = detectDifferences(
      [payment('A', 'UNKNOWN', '350.00', sentAt)],
      [],
      options,
    );
    expect(result.resolutions).toEqual([]);
  });

  it('leaves an unknown payment without a sent time untouched', () => {
    const result = detectDifferences([payment('A', 'UNKNOWN')], [], options);
    expect(result.resolutions).toEqual([]);
  });

  it('flags settlement entries without any PayLink payment as UNKNOWN_REFERENCE', () => {
    const result = detectDifferences([], [record('GHOST')], options);
    expect(result.differences[0]).toMatchObject({
      paymentRef: 'GHOST',
      type: 'UNKNOWN_REFERENCE',
      paylinkState: null,
    });
  });

  it('ignores payments still in flight', () => {
    const result = detectDifferences(
      [payment('A', 'SENT_TO_BILLER'), payment('B', 'FUNDS_HELD')],
      [record('A')],
      options,
    );
    expect(result.differences).toEqual([]);
    expect(result.resolutions).toEqual([]);
  });
});
