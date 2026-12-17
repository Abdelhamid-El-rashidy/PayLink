import { Money } from '../../../common/domain/money';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { LedgerEntryInput } from '../domain/ledger';
import { LedgerEntryType } from '../domain/enums';
import { NormalizedPage } from '../domain/pagination';

export interface LedgerInsertInput {
  walletId: string;
  type: LedgerEntryType;
  amount: Money;
  referenceId: string;
}

export interface LedgerEntryRecord {
  id: string;
  walletId: string;
  type: LedgerEntryType;
  amount: Money;
  referenceId: string;
  createdAt: Date;
}

export interface LedgerPage {
  items: LedgerEntryRecord[];
  total: number;
}

export interface CairoDay {
  start: Date;
  end: Date;
}

/** Data access for the append-only ledger. All methods take the caller's transaction. */
export abstract class LedgerRepository {
  /** Serialises concurrent appends to one wallet (no mutable balance row to lock). */
  abstract lockWallet(walletId: string, tx: Tx): Promise<void>;
  abstract findInputs(walletId: string, tx: Tx): Promise<LedgerEntryInput[]>;
  abstract findTopUpsInDay(
    walletId: string,
    day: CairoDay,
    tx: Tx,
  ): Promise<Money[]>;
  abstract page(
    walletId: string,
    page: NormalizedPage,
    tx: Tx,
  ): Promise<LedgerPage>;
  abstract insert(input: LedgerInsertInput, tx: Tx): Promise<LedgerEntryRecord>;
}
