import { Injectable } from '@nestjs/common';
import { Money } from '../../../common/domain/money';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { AuditLogService } from '../../audit';
import { applyEntry } from '../domain/ledger';
import { LedgerEntryType } from '../domain/enums';
import { NormalizedPage } from '../domain/pagination';
import { AccountActor } from './accounts.service';
import {
  CairoDay,
  LedgerEntryRecord,
  LedgerPage,
  LedgerRepository,
} from './ledger.repository';

export interface LedgerAppendInput {
  walletId: string;
  type: LedgerEntryType;
  amount: Money;
  referenceId: string;
  actor: AccountActor;
}

/** Balances are always derived from the entries; nothing mutable is stored on the wallet. */
export type WalletMoney = { available: Money; held: Money };

const emptyBalances = (): WalletMoney => ({
  available: Money.zero(),
  held: Money.zero(),
});

@Injectable()
export class LedgerService {
  constructor(
    private readonly repo: LedgerRepository,
    private readonly audit: AuditLogService,
  ) {}

  /**
   * The only way a balance can change. One entry -> exactly one audit record in the same tx
   * (NFR-5). Rejects an append that would drive a balance negative (NFR-1).
   */
  /** Call before any balance-dependent check so concurrent appends cannot both pass it. */
  async lockWallet(walletId: string, tx: Tx): Promise<void> {
    await this.repo.lockWallet(walletId, tx);
  }

  async append(input: LedgerAppendInput, tx: Tx): Promise<LedgerEntryRecord> {
    await this.repo.lockWallet(input.walletId, tx);
    const existing = await this.repo.findInputs(input.walletId, tx);
    const totals = existing.reduce(applyEntry, emptyBalances());
    // Reuse the same pure rule to validate the new entry before persisting anything.
    applyEntry(totals, { type: input.type, amount: input.amount });

    const saved = await this.repo.insert(
      {
        walletId: input.walletId,
        type: input.type,
        amount: input.amount,
        referenceId: input.referenceId,
      },
      tx,
    );

    await this.audit.record(
      {
        actorId: input.actor.actorId,
        actorRole: input.actor.actorRole,
        action: 'LEDGER_ENTRY_CREATED',
        entityType: 'ledger_entry',
        entityId: saved.id,
        newValue: {
          walletId: saved.walletId,
          type: saved.type,
          amount: saved.amount.toString(),
          referenceId: saved.referenceId,
        },
        referenceId: saved.referenceId,
      },
      tx,
    );
    return saved;
  }

  async balances(walletId: string, tx: Tx): Promise<WalletMoney> {
    const entries = await this.repo.findInputs(walletId, tx);
    return entries.reduce(applyEntry, emptyBalances());
  }

  async history(
    walletId: string,
    page: NormalizedPage,
    tx: Tx,
  ): Promise<LedgerPage> {
    return this.repo.page(walletId, page, tx);
  }

  /** Completed top-ups in a Cairo business day (US-6/US-7 daily limit). */
  async sumTopUps(walletId: string, day: CairoDay, tx: Tx): Promise<Money> {
    const amounts = await this.repo.findTopUpsInDay(walletId, day, tx);
    return Money.sum(amounts);
  }
}
