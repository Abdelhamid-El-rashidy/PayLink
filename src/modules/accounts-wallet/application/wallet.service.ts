import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Clock } from '../../../common/domain/clock';
import { cairoDayBounds } from '../../../common/domain/cairo-time';
import {
  AccountBlockedError,
  BadRequestError,
  BusinessRuleError,
  ForbiddenError,
  IdempotencyConflictError,
  NotFoundError,
} from '../../../common/domain/errors';
import { Money } from '../../../common/domain/money';
import { Tx, UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import { LimitsConfig } from '../../../config/limits.config';
import { Role } from '../../auth/domain/role.enum';
import { Account } from '../domain/account';
import { AccountType, LedgerEntryType } from '../domain/enums';
import { statusForEntry, LedgerEntryStatus } from '../domain/ledger';
import {
  Page,
  PageRequest,
  normalizePage,
  paginate,
} from '../domain/pagination';
import {
  assertTopUpAmount,
  isValidIdempotencyKey,
  TopUpChannel,
  TOP_UP_KEY_TTL_MS,
  topUpFingerprint,
} from '../domain/top-up';
import {
  AccountEntity,
  WalletEntity,
} from '../infrastructure/account-wallet.entity';
import { AccountActor } from './accounts.service';
import { AccountsRepository } from './accounts.repository';
import { CardAuthorization, CardTopUpPort } from './card-top-up.port';
import { LedgerService } from './ledger.service';
import { TopUpRecord, TopUpRepository, TopUpStatus } from './top-up.repository';

export interface CardTopUpInput {
  accountId: string;
  amount: Money;
  idempotencyKey: string;
  cardToken: string;
  actor: AccountActor;
}

export interface AgentCashTopUpInput {
  customerAccountId: string;
  agentAccountId: string;
  amount: Money;
  idempotencyKey: string;
  actor: AccountActor;
}

export interface TopUpResult {
  topUpId: string;
  walletId: string;
  accountId: string;
  channel: TopUpChannel;
  amount: string;
  status: TopUpStatus;
  ledgerEntryId: string;
  availableBalance: string;
  heldBalance: string;
  createdAt: string;
  agentAccountId?: string | null;
}

export interface WalletBalanceView {
  accountId: string;
  walletId: string;
  currency: string;
  availableBalance: string;
  heldBalance: string;
}

export interface HistoryEntryView {
  entryId: string;
  walletId: string;
  type: LedgerEntryType;
  amount: string;
  referenceId: string;
  status: LedgerEntryStatus;
  createdAt: string;
}

interface TopUpRequest {
  accountId: string;
  amount: Money;
  idempotencyKey: string;
  channel: TopUpChannel;
  actor: AccountActor;
  agentAccountId: string | null;
  authorize: () => Promise<CardAuthorization>;
}

/** A decline is a committed result (so its key replays), not a rolled-back exception. */
type TopUpOutcome =
  | { kind: 'COMPLETED'; result: TopUpResult }
  | { kind: 'DECLINED'; reason: string };

@Injectable()
export class WalletService {
  constructor(
    private readonly accounts: AccountsRepository,
    private readonly ledger: LedgerService,
    private readonly topUps: TopUpRepository,
    private readonly card: CardTopUpPort,
    private readonly limits: LimitsConfig,
    private readonly clock: Clock,
    private readonly uow: UnitOfWork,
  ) {}

  async getBalance(accountId: string): Promise<WalletBalanceView> {
    return this.uow.run(async (tx) => {
      const wallet = await this.requireWallet(accountId, tx);
      const balances = await this.ledger.balances(wallet.id, tx);
      return {
        accountId,
        walletId: wallet.id,
        currency: wallet.currency,
        availableBalance: balances.available.toString(),
        heldBalance: balances.held.toString(),
      };
    });
  }

  async getHistory(
    accountId: string,
    request: PageRequest = {},
  ): Promise<Page<HistoryEntryView>> {
    const page = normalizePage(request);
    return this.uow.run(async (tx) => {
      const wallet = await this.requireWallet(accountId, tx);
      const result = await this.ledger.history(wallet.id, page, tx);
      return paginate(
        result.items.map((item) => ({
          entryId: item.id,
          walletId: item.walletId,
          type: item.type,
          amount: item.amount.toString(),
          referenceId: item.referenceId,
          status: statusForEntry(item.type),
          createdAt: item.createdAt.toISOString(),
        })),
        result.total,
        request,
      );
    });
  }

  async topUpByCard(input: CardTopUpInput): Promise<TopUpResult> {
    const outcome = await this.uow.run((tx) =>
      this.processTopUp(
        {
          accountId: input.accountId,
          amount: input.amount,
          idempotencyKey: input.idempotencyKey,
          channel: 'CARD',
          actor: input.actor,
          agentAccountId: null,
          authorize: () => this.card.authorize(input.cardToken, input.amount),
        },
        tx,
      ),
    );
    return this.finish(outcome);
  }

  async topUpByCash(input: AgentCashTopUpInput): Promise<TopUpResult> {
    if (input.actor.actorRole !== Role.AGENT) {
      throw new ForbiddenError('Only agents can submit cash top-ups');
    }
    const outcome = await this.uow.run(async (tx) => {
      const agentAccount = await this.requireAccount(input.agentAccountId, tx);
      if (agentAccount.type !== AccountType.AGENT) {
        throw new ForbiddenError('Only agent accounts can submit cash top-ups');
      }
      this.assertActive(agentAccount);

      return this.processTopUp(
        {
          accountId: input.customerAccountId,
          amount: input.amount,
          idempotencyKey: input.idempotencyKey,
          channel: 'AGENT_CASH',
          actor: input.actor,
          agentAccountId: agentAccount.id,
          authorize: () => Promise.resolve({ approved: true }),
        },
        tx,
      );
    });
    return this.finish(outcome);
  }

  private finish(outcome: TopUpOutcome): TopUpResult {
    if (outcome.kind === 'DECLINED') {
      throw new BusinessRuleError(outcome.reason, 'Top-up was declined', {
        reason: outcome.reason,
      });
    }
    return outcome.result;
  }

  private async processTopUp(
    request: TopUpRequest,
    tx: Tx,
  ): Promise<TopUpOutcome> {
    if (!isValidIdempotencyKey(request.idempotencyKey)) {
      throw new BadRequestError(
        'idempotencyKey must be a non-blank string of at most 200 characters',
        'INVALID_IDEMPOTENCY_KEY',
      );
    }

    const now = this.clock.now();
    // Serialise duplicate submissions for the same account + key under READ COMMITTED.
    await tx.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      `topup:${request.accountId}:${request.idempotencyKey}`,
    ]);

    const existing = await this.topUps.findActive(
      request.accountId,
      request.idempotencyKey,
      now,
      tx,
    );
    const fingerprint = topUpFingerprint({
      amount: request.amount,
      channel: request.channel,
    });
    if (existing) {
      if (existing.fingerprint !== fingerprint) {
        throw new IdempotencyConflictError();
      }
      return this.replay(existing);
    }

    const account = await this.requireAccount(request.accountId, tx);
    if (account.type !== AccountType.CUSTOMER) {
      throw new BadRequestError(
        'Top-ups are only allowed for customer accounts',
        'INVALID_TOP_UP_ACCOUNT',
      );
    }
    this.assertActive(account);
    const wallet = await this.requireWallet(request.accountId, tx);

    // Serialise the daily-limit read with every ledger append on this wallet. Without this,
    // two different keys could both read the same "used today" and both exceed the limit.
    await this.ledger.lockWallet(wallet.id, tx);

    const [dailyLimit, usedToday] = await Promise.all([
      this.limits.dailyLimit(account.verificationLevel),
      this.ledger.sumTopUps(wallet.id, cairoDayBounds(now), tx),
    ]);
    assertTopUpAmount(request.amount, dailyLimit, usedToday);

    const authorization = await request.authorize();
    if (!authorization.approved) {
      const reason = authorization.reason ?? 'CARD_DECLINED';
      await this.topUps.insert(
        this.newRecord(request, wallet.id, 'DECLINED', reason, now),
        tx,
      );
      // Return (not throw) so the decline record commits; finish() reports the 422 after commit.
      return { kind: 'DECLINED', reason };
    }

    const record = await this.topUps.insert(
      this.newRecord(request, wallet.id, 'COMPLETED', null, now),
      tx,
    );
    const entry = await this.ledger.append(
      {
        walletId: wallet.id,
        type: LedgerEntryType.TOP_UP,
        amount: request.amount,
        referenceId: record.id,
        actor: request.actor,
      },
      tx,
    );
    const balances = await this.ledger.balances(wallet.id, tx);
    const result: TopUpResult = {
      topUpId: record.id,
      walletId: wallet.id,
      accountId: request.accountId,
      channel: request.channel,
      amount: request.amount.toString(),
      status: 'COMPLETED',
      ledgerEntryId: entry.id,
      availableBalance: balances.available.toString(),
      heldBalance: balances.held.toString(),
      createdAt: record.createdAt.toISOString(),
      ...(request.agentAccountId
        ? { agentAccountId: request.agentAccountId }
        : {}),
    };
    await this.topUps.complete(
      record.id,
      entry.id,
      result as unknown as Record<string, unknown>,
      tx,
    );
    return { kind: 'COMPLETED', result };
  }

  private replay(record: TopUpRecord): TopUpOutcome {
    if (record.status === 'DECLINED') {
      return {
        kind: 'DECLINED',
        reason: record.declineReason ?? 'CARD_DECLINED',
      };
    }
    return {
      kind: 'COMPLETED',
      result: record.response as unknown as TopUpResult,
    };
  }

  private newRecord(
    request: TopUpRequest,
    walletId: string,
    status: TopUpStatus,
    declineReason: string | null,
    now: Date,
  ): TopUpRecord {
    return {
      id: randomUUID(),
      accountId: request.accountId,
      walletId,
      agentAccountId: request.agentAccountId,
      channel: request.channel,
      amount: request.amount,
      idempotencyKey: request.idempotencyKey,
      fingerprint: topUpFingerprint({
        amount: request.amount,
        channel: request.channel,
      }),
      status,
      declineReason,
      ledgerEntryId: null,
      response: {},
      createdAt: now,
      expiresAt: new Date(now.getTime() + TOP_UP_KEY_TTL_MS),
    };
  }

  private assertActive(account: AccountEntity): void {
    const domainAccount = Account.from(account);
    if (domainAccount.isBlocked(this.clock.now())) {
      throw new AccountBlockedError(account.blockedUntil ?? undefined);
    }
  }

  private async requireAccount(
    accountId: string,
    tx: Tx,
  ): Promise<AccountEntity> {
    const account = await this.accounts.findById(accountId, tx);
    if (!account) throw new NotFoundError('Account not found');
    return account;
  }

  private async requireWallet(
    accountId: string,
    tx: Tx,
  ): Promise<WalletEntity> {
    const wallet = await this.accounts.findWalletByAccountId(accountId, tx);
    if (!wallet) throw new NotFoundError('Wallet not found');
    return wallet;
  }
}
