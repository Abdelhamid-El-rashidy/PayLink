import { Money } from '../../../common/domain/money';
import { LedgerEntryType } from './enums';
import {
  LedgerEntryInput,
  balancesFromEntries,
  statusForEntry,
} from './ledger';

const entry = (
  type: LedgerEntryType,
  amount: string,
): LedgerEntryInput => ({ type, amount: Money.of(amount) });

describe('ledger balances', () => {
  it('reports zero balances for a wallet with no entries', () => {
    expect(balancesFromEntries([])).toEqual({
      available: '0.00',
      held: '0.00',
    });
  });

  it('moves money from available to held on a hold and back on capture', () => {
    const balances = balancesFromEntries([
      entry(LedgerEntryType.TOP_UP, '1000.00'),
      entry(LedgerEntryType.HOLD_PLACED, '352.50'),
    ]);
    expect(balances).toEqual({ available: '647.50', held: '352.50' });

    expect(
      balancesFromEntries([
        entry(LedgerEntryType.TOP_UP, '1000.00'),
        entry(LedgerEntryType.HOLD_PLACED, '352.50'),
        entry(LedgerEntryType.HOLD_CAPTURED, '352.50'),
      ]),
    ).toEqual({ available: '647.50', held: '0.00' });
  });

  it('returns held money to available on a release', () => {
    const balances = balancesFromEntries([
      entry(LedgerEntryType.TOP_UP, '1000.00'),
      entry(LedgerEntryType.HOLD_PLACED, '352.50'),
      entry(LedgerEntryType.HOLD_RELEASED, '352.50'),
    ]);
    expect(balances).toEqual({ available: '1000.00', held: '0.00' });
  });

  it('credits fee, commission and refund entries to available only', () => {
    const balances = balancesFromEntries([
      entry(LedgerEntryType.FEE_CREDIT, '2.50'),
      entry(LedgerEntryType.COMMISSION_CREDIT, '1.00'),
      entry(LedgerEntryType.REFUND, '50.00'),
    ]);
    expect(balances).toEqual({ available: '53.50', held: '0.00' });
  });

  it('rejects a non-positive entry amount', () => {
    expect(() =>
      balancesFromEntries([entry(LedgerEntryType.TOP_UP, '0.00')]),
    ).toThrow(expect.objectContaining({ code: 'INVALID_LEDGER_AMOUNT' }));
    expect(() =>
      balancesFromEntries([entry(LedgerEntryType.TOP_UP, '-1.00')]),
    ).toThrow(expect.objectContaining({ code: 'INVALID_LEDGER_AMOUNT' }));
  });

  it('refuses to report a negative balance', () => {
    expect(() =>
      balancesFromEntries([entry(LedgerEntryType.HOLD_PLACED, '1.00')]),
    ).toThrow(expect.objectContaining({ code: 'NEGATIVE_WALLET_BALANCE' }));
    expect(() =>
      balancesFromEntries([
        entry(LedgerEntryType.TOP_UP, '10.00'),
        entry(LedgerEntryType.HOLD_PLACED, '5.00'),
        entry(LedgerEntryType.HOLD_RELEASED, '6.00'),
      ]),
    ).toThrow(expect.objectContaining({ code: 'NEGATIVE_WALLET_BALANCE' }));
  });

  it('does not mutate the entries it reads', () => {
    const entries = [
      entry(LedgerEntryType.TOP_UP, '100.00'),
      entry(LedgerEntryType.HOLD_PLACED, '40.00'),
    ];
    balancesFromEntries(entries);
    expect(entries.map((item) => item.amount.toString())).toEqual([
      '100.00',
      '40.00',
    ]);
  });

  it('derives the history status from the entry type', () => {
    expect(statusForEntry(LedgerEntryType.TOP_UP)).toBe('COMPLETED');
    expect(statusForEntry(LedgerEntryType.HOLD_PLACED)).toBe('HELD');
    expect(statusForEntry(LedgerEntryType.HOLD_CAPTURED)).toBe('CAPTURED');
    expect(statusForEntry(LedgerEntryType.HOLD_RELEASED)).toBe('RELEASED');
    expect(statusForEntry(LedgerEntryType.FEE_CREDIT)).toBe('COMPLETED');
    expect(statusForEntry(LedgerEntryType.COMMISSION_CREDIT)).toBe(
      'COMPLETED',
    );
    expect(statusForEntry(LedgerEntryType.REFUND)).toBe('COMPLETED');
  });
});
