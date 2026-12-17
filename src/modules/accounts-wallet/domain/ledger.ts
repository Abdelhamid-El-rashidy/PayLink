import { BusinessRuleError } from '../../../common/domain/errors';
import { Money } from '../../../common/domain/money';
import { LedgerEntryType } from './enums';

export interface LedgerEntryInput {
  type: LedgerEntryType;
  amount: Money;
}

export interface WalletBalances {
  available: string;
  held: string;
}

/** Status shown in history; derived from the entry type, never stored. */
export type LedgerEntryStatus = 'COMPLETED' | 'HELD' | 'CAPTURED' | 'RELEASED';

const ENTRY_STATUS: Record<LedgerEntryType, LedgerEntryStatus> = {
  [LedgerEntryType.TOP_UP]: 'COMPLETED',
  [LedgerEntryType.HOLD_PLACED]: 'HELD',
  [LedgerEntryType.HOLD_CAPTURED]: 'CAPTURED',
  [LedgerEntryType.HOLD_RELEASED]: 'RELEASED',
  [LedgerEntryType.FEE_CREDIT]: 'COMPLETED',
  [LedgerEntryType.COMMISSION_CREDIT]: 'COMPLETED',
  [LedgerEntryType.REFUND]: 'COMPLETED',
};

export function statusForEntry(type: LedgerEntryType): LedgerEntryStatus {
  const status = ENTRY_STATUS[type];
  if (!status) {
    throw new BusinessRuleError(
      'UNKNOWN_LEDGER_ENTRY_TYPE',
      `Unsupported ledger entry type ${String(type)}`,
    );
  }
  return status;
}

/** The only valid money movements. Every row is append-only and has exactly one effect. */
const EFFECTS: Record<
  LedgerEntryType,
  { available: -1 | 0 | 1; held: -1 | 0 | 1 }
> = {
  [LedgerEntryType.TOP_UP]: { available: 1, held: 0 },
  [LedgerEntryType.HOLD_PLACED]: { available: -1, held: 1 },
  [LedgerEntryType.HOLD_CAPTURED]: { available: 0, held: -1 },
  [LedgerEntryType.HOLD_RELEASED]: { available: 1, held: -1 },
  [LedgerEntryType.FEE_CREDIT]: { available: 1, held: 0 },
  [LedgerEntryType.COMMISSION_CREDIT]: { available: 1, held: 0 },
  [LedgerEntryType.REFUND]: { available: 1, held: 0 },
};

export function applyEntry(
  balances: { available: Money; held: Money },
  entry: LedgerEntryInput,
): { available: Money; held: Money } {
  const effect = EFFECTS[entry.type];
  if (!effect) {
    throw new BusinessRuleError(
      'UNKNOWN_LEDGER_ENTRY_TYPE',
      `Unsupported ledger entry type ${String(entry.type)}`,
    );
  }
  if (!entry.amount.isPositive()) {
    throw new BusinessRuleError(
      'INVALID_LEDGER_AMOUNT',
      'Ledger entry amount must be positive',
      { amount: entry.amount.toString() },
    );
  }

  const available = balances.available.add(
    effect.available === 1
      ? entry.amount
      : effect.available === -1
        ? entry.amount.multiply('-1')
        : Money.zero(),
  );
  const held = balances.held.add(
    effect.held === 1
      ? entry.amount
      : effect.held === -1
        ? entry.amount.multiply('-1')
        : Money.zero(),
  );

  if (available.isNegative() || held.isNegative()) {
    throw new BusinessRuleError(
      'NEGATIVE_WALLET_BALANCE',
      'Ledger entries would make a wallet balance negative',
      {
        available: available.toString(),
        held: held.toString(),
      },
    );
  }
  return { available, held };
}

/** Wallet balances are derived, never stored: they are the sum of all ledger entries. */
export function balancesFromEntries(
  entries: ReadonlyArray<LedgerEntryInput>,
): WalletBalances {
  const totals = entries.reduce(applyEntry, {
    available: Money.zero(),
    held: Money.zero(),
  });
  return {
    available: totals.available.toString(),
    held: totals.held.toString(),
  };
}
