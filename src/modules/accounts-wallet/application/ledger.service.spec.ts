import { Money } from '../../../common/domain/money';
import { AuditLogService } from '../../audit';
import { LedgerEntryType } from '../domain/enums';
import { AccountActor } from './accounts.service';
import { LedgerRepository } from './ledger.repository';
import { LedgerService } from './ledger.service';

const tx = { query: jest.fn() };
const actor: AccountActor = { actorId: 'cred-1', actorRole: 'CUSTOMER' };
const createdAt = new Date('2026-12-14T10:00:00Z');

function setup() {
  const repo = {
    lockWallet: jest.fn(),
    findInputs: jest.fn().mockResolvedValue([]),
    findTopUpsInDay: jest.fn().mockResolvedValue([]),
    page: jest.fn(),
    insert: jest.fn(async (input) => ({
      id: 'entry-1',
      walletId: input.walletId,
      type: input.type,
      amount: input.amount,
      referenceId: input.referenceId,
      createdAt,
    })),
  };
  const audit = { record: jest.fn() };
  const service = new LedgerService(
    repo as unknown as LedgerRepository,
    audit as unknown as AuditLogService,
  );
  return { service, repo, audit };
}

const input = {
  walletId: 'wallet-1',
  type: LedgerEntryType.TOP_UP,
  amount: Money.of('500.00'),
  referenceId: 'topup-1',
  actor,
};

describe('LedgerService (T3)', () => {
  it('appends an entry and writes exactly one matching audit record in the same tx', async () => {
    const { service, repo, audit } = setup();

    const result = await service.append(input, tx as never);

    expect(repo.lockWallet).toHaveBeenCalledWith('wallet-1', tx);
    expect(repo.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        walletId: 'wallet-1',
        type: LedgerEntryType.TOP_UP,
        amount: Money.of('500.00'),
        referenceId: 'topup-1',
      }),
      tx,
    );
    expect(audit.record).toHaveBeenCalledTimes(1);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'cred-1',
        actorRole: 'CUSTOMER',
        action: 'LEDGER_ENTRY_CREATED',
        entityType: 'ledger_entry',
        entityId: 'entry-1',
        referenceId: 'topup-1',
      }),
      tx,
    );
    expect(result.id).toBe('entry-1');
  });

  it('refuses an append that would make a balance negative and audits nothing', async () => {
    const { service, audit } = setup();

    await expect(
      service.append(
        { ...input, type: LedgerEntryType.HOLD_PLACED },
        tx as never,
      ),
    ).rejects.toMatchObject({ code: 'NEGATIVE_WALLET_BALANCE' });
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('derives balances from entries, not from stored wallet columns', async () => {
    const { service, repo } = setup();
    repo.findInputs.mockResolvedValue([
      { type: LedgerEntryType.TOP_UP, amount: Money.of('1000.00') },
      { type: LedgerEntryType.HOLD_PLACED, amount: Money.of('352.50') },
    ]);

    const balances = await service.balances('wallet-1', tx as never);

    expect({
      available: balances.available.toString(),
      held: balances.held.toString(),
    }).toEqual({ available: '647.50', held: '352.50' });
  });
});
