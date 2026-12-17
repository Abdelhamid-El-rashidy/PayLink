import { Money } from '../../../common/domain/money';
import { FakeClock } from '../../../common/testing/fake-clock';
import { UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import { LimitsConfig } from '../../../config/limits.config';
import { Role } from '../../auth/domain/role.enum';
import {
  AccountType,
  LedgerEntryType,
  VerificationLevel,
} from '../domain/enums';
import {
  AccountEntity,
  WalletEntity,
} from '../infrastructure/account-wallet.entity';
import { AccountsRepository } from './accounts.repository';
import { CardTopUpPort } from './card-top-up.port';
import { LedgerService } from './ledger.service';
import { TopUpRecord, TopUpRepository } from './top-up.repository';
import { WalletService } from './wallet.service';

const now = new Date('2026-12-14T10:00:00Z');
const tx = { query: jest.fn().mockResolvedValue([]) };

const customer = {
  id: 'acc-1',
  type: AccountType.CUSTOMER,
  verificationLevel: VerificationLevel.BASIC,
  blocked: false,
  blockedUntil: null,
  fullName: 'Customer',
  phone: '+201000000001',
  email: null,
  shopName: null,
  terminalCode: null,
  createdAt: now,
} as AccountEntity;

const agent = {
  ...customer,
  id: 'agent-1',
  type: AccountType.AGENT,
  phone: '+201000000002',
} as AccountEntity;

const wallet = {
  id: 'wallet-1',
  accountId: 'acc-1',
  currency: 'EGP',
  createdAt: now,
} as WalletEntity;

const customerActor = { actorId: 'cred-customer', actorRole: Role.CUSTOMER };
const agentActor = { actorId: 'cred-agent', actorRole: Role.AGENT };

const savedResponse = {
  topUpId: 'topup-old',
  walletId: 'wallet-1',
  accountId: 'acc-1',
  channel: 'CARD',
  amount: '500.00',
  status: 'COMPLETED',
  ledgerEntryId: 'entry-old',
  availableBalance: '500.00',
  heldBalance: '0.00',
  createdAt: now.toISOString(),
};

const existingRecord = (fingerprint = 'CARD:500.00'): TopUpRecord => ({
  id: 'topup-old',
  accountId: 'acc-1',
  walletId: 'wallet-1',
  agentAccountId: null,
  channel: 'CARD',
  amount: Money.of('500.00'),
  idempotencyKey: 'key-1',
  fingerprint,
  status: 'COMPLETED',
  declineReason: null,
  ledgerEntryId: 'entry-old',
  response: savedResponse,
  createdAt: now,
  expiresAt: new Date(now.getTime() + 24 * 60 * 60 * 1000),
});

function setup(
  options: {
    existing?: TopUpRecord | null;
    cardApproved?: boolean;
    usedToday?: string;
    agentBlocked?: boolean;
  } = {},
) {
  const accounts = {
    findById: jest.fn(async (id: string) => {
      if (id === 'acc-1') return customer;
      if (id === 'agent-1')
        return options.agentBlocked ? { ...agent, blocked: true } : agent;
      return null;
    }),
    findWalletByAccountId: jest.fn().mockResolvedValue(wallet),
  };
  const ledger = {
    lockWallet: jest.fn(),
    append: jest.fn(async (input) => ({
      id: 'entry-1',
      walletId: input.walletId,
      type: input.type,
      amount: input.amount,
      referenceId: input.referenceId,
      createdAt: now,
    })),
    balances: jest
      .fn()
      .mockResolvedValue({ available: Money.of('500.00'), held: Money.zero() }),
    history: jest.fn().mockResolvedValue({ items: [], total: 0 }),
    sumTopUps: jest
      .fn()
      .mockResolvedValue(Money.of(options.usedToday ?? '0.00')),
  };
  const topUps = {
    findActive: jest.fn().mockResolvedValue(options.existing ?? null),
    insert: jest.fn(async (record) => record),
    complete: jest.fn(),
  };
  const card = {
    authorize: jest
      .fn()
      .mockResolvedValue({ approved: options.cardApproved ?? true }),
  };
  const limits = {
    dailyLimit: jest.fn().mockResolvedValue(Money.of('5000.00')),
  };
  const uow = { run: jest.fn((work) => work(tx)) };
  const service = new WalletService(
    accounts as unknown as AccountsRepository,
    ledger as unknown as LedgerService,
    topUps as unknown as TopUpRepository,
    card as unknown as CardTopUpPort,
    limits as unknown as LimitsConfig,
    new FakeClock(now),
    uow as unknown as UnitOfWork,
  );
  return { service, accounts, ledger, topUps, card, limits, uow };
}

const cardInput = {
  accountId: 'acc-1',
  amount: Money.of('500.00'),
  idempotencyKey: 'key-1',
  cardToken: '4242424242424242',
  actor: customerActor,
};

const cashInput = {
  customerAccountId: 'acc-1',
  agentAccountId: 'agent-1',
  amount: Money.of('500.00'),
  idempotencyKey: 'key-2',
  actor: agentActor,
};

describe('WalletService (T3)', () => {
  it('appends a TOP_UP entry and returns derived balances for an accepted card', async () => {
    const { service, ledger, card, topUps } = setup();

    const result = await service.topUpByCard(cardInput);

    expect(card.authorize).toHaveBeenCalledWith(
      '4242424242424242',
      Money.of('500.00'),
    );
    expect(ledger.append).toHaveBeenCalledWith(
      expect.objectContaining({
        walletId: 'wallet-1',
        type: LedgerEntryType.TOP_UP,
        amount: Money.of('500.00'),
        actor: customerActor,
      }),
      tx,
    );
    expect(result).toMatchObject({
      accountId: 'acc-1',
      walletId: 'wallet-1',
      channel: 'CARD',
      amount: '500.00',
      status: 'COMPLETED',
      ledgerEntryId: 'entry-1',
      availableBalance: '500.00',
      heldBalance: '0.00',
    });
    expect(topUps.complete).toHaveBeenCalledWith(
      expect.any(String),
      'entry-1',
      result,
      tx,
    );
  });

  it('locks the wallet before checking the daily limit', async () => {
    const { service, ledger } = setup();

    await service.topUpByCard(cardInput);

    expect(ledger.lockWallet).toHaveBeenCalledWith('wallet-1', tx);
    expect(ledger.lockWallet.mock.invocationCallOrder[0]).toBeLessThan(
      ledger.sumTopUps.mock.invocationCallOrder[0],
    );
  });

  it('rejects a blank idempotency key before authorising or moving money', async () => {
    const { service, card, ledger, topUps } = setup();

    await expect(
      service.topUpByCard({ ...cardInput, idempotencyKey: '   ' }),
    ).rejects.toMatchObject({ code: 'INVALID_IDEMPOTENCY_KEY' });
    expect(card.authorize).not.toHaveBeenCalled();
    expect(ledger.append).not.toHaveBeenCalled();
    expect(topUps.insert).not.toHaveBeenCalled();
  });

  it('records a declined card without touching the ledger and reports the reason', async () => {
    const { service, ledger, topUps } = setup({ cardApproved: false });

    await expect(service.topUpByCard(cardInput)).rejects.toMatchObject({
      code: 'CARD_DECLINED',
      details: { reason: 'CARD_DECLINED' },
    });
    expect(ledger.append).not.toHaveBeenCalled();
    expect(topUps.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        status: 'DECLINED',
        declineReason: 'CARD_DECLINED',
      }),
      tx,
    );
    expect(topUps.complete).not.toHaveBeenCalled();
  });

  it('replays the original saved response for the same key and payload', async () => {
    const { service, ledger, card, topUps } = setup({
      existing: existingRecord(),
    });

    await expect(service.topUpByCard(cardInput)).resolves.toEqual(
      savedResponse,
    );
    expect(card.authorize).not.toHaveBeenCalled();
    expect(ledger.append).not.toHaveBeenCalled();
    expect(topUps.insert).not.toHaveBeenCalled();
  });

  it('replays a committed card decline without re-authorising', async () => {
    const declined: TopUpRecord = {
      ...existingRecord(),
      status: 'DECLINED',
      declineReason: 'CARD_DECLINED',
      ledgerEntryId: null,
      response: {},
    };
    const { service, card, ledger, topUps } = setup({ existing: declined });

    await expect(service.topUpByCard(cardInput)).rejects.toMatchObject({
      code: 'CARD_DECLINED',
      details: { reason: 'CARD_DECLINED' },
    });
    expect(card.authorize).not.toHaveBeenCalled();
    expect(ledger.append).not.toHaveBeenCalled();
    expect(topUps.insert).not.toHaveBeenCalled();
  });

  it('rejects the same key used with a different amount', async () => {
    const { service, ledger } = setup({
      existing: existingRecord('CARD:600.00'),
    });

    await expect(service.topUpByCard(cardInput)).rejects.toMatchObject({
      code: 'IDEMPOTENCY_CONFLICT',
    });
    expect(ledger.append).not.toHaveBeenCalled();
  });

  it('rejects the same key used with a different channel', async () => {
    const { service, ledger } = setup({
      existing: existingRecord('AGENT_CASH:500.00'),
    });

    await expect(service.topUpByCard(cardInput)).rejects.toMatchObject({
      code: 'IDEMPOTENCY_CONFLICT',
    });
    expect(ledger.append).not.toHaveBeenCalled();
  });

  it('limits top-ups to today’s remaining allowance on the customer account', async () => {
    const { service, ledger } = setup({ usedToday: '4800.00' });

    await expect(
      service.topUpByCard({
        ...cardInput,
        amount: Money.of('300.00'),
        idempotencyKey: 'key-limit',
      }),
    ).rejects.toMatchObject({ code: 'DAILY_LIMIT_EXCEEDED' });
    expect(ledger.sumTopUps).toHaveBeenCalledWith(
      'wallet-1',
      expect.objectContaining({
        start: expect.any(Date),
        end: expect.any(Date),
      }),
      tx,
    );
    expect(ledger.append).not.toHaveBeenCalled();
  });

  it('links an agent cash top-up to the submitting agent', async () => {
    const { service, ledger, card } = setup();

    const result = await service.topUpByCash(cashInput);

    expect(result).toMatchObject({
      channel: 'AGENT_CASH',
      agentAccountId: 'agent-1',
      status: 'COMPLETED',
    });
    expect(card.authorize).not.toHaveBeenCalled();
    expect(ledger.append).toHaveBeenCalledWith(
      expect.objectContaining({ actor: agentActor }),
      tx,
    );
  });

  it('rejects an inactive agent without moving money', async () => {
    const { service, ledger } = setup({ agentBlocked: true });

    await expect(service.topUpByCash(cashInput)).rejects.toMatchObject({
      code: 'ACCOUNT_BLOCKED',
    });
    expect(ledger.append).not.toHaveBeenCalled();
  });

  it('rejects an actor who is not logged in with the agent role', async () => {
    const { service, ledger } = setup();

    await expect(
      service.topUpByCash({
        ...cashInput,
        actor: { actorId: 'cred-agent', actorRole: Role.CUSTOMER },
      }),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(ledger.append).not.toHaveBeenCalled();
  });

  it('returns derived balances from the ledger', async () => {
    const { service } = setup();

    await expect(service.getBalance('acc-1')).resolves.toEqual({
      accountId: 'acc-1',
      walletId: 'wallet-1',
      currency: 'EGP',
      availableBalance: '500.00',
      heldBalance: '0.00',
    });
  });

  it('paginates history with a derived display status', async () => {
    const { service, ledger } = setup();
    ledger.history.mockResolvedValue({
      items: [
        {
          id: 'entry-1',
          walletId: 'wallet-1',
          type: LedgerEntryType.HOLD_PLACED,
          amount: Money.of('10.00'),
          referenceId: 'payment-1',
          createdAt: now,
        },
      ],
      total: 1,
    });

    const result = await service.getHistory('acc-1', { page: 1, pageSize: 20 });

    expect(result).toMatchObject({
      page: 1,
      pageSize: 20,
      total: 1,
      totalPages: 1,
      hasNext: false,
    });
    expect(result.items[0]).toMatchObject({
      entryId: 'entry-1',
      type: LedgerEntryType.HOLD_PLACED,
      amount: '10.00',
      referenceId: 'payment-1',
      status: 'HELD',
      createdAt: now.toISOString(),
    });
  });
});
