import { Money } from '../../../common/domain/money';
import { FakeClock } from '../../../common/testing/fake-clock';
import { LimitsConfig } from '../../../config/limits.config';
import { AuditLogService } from '../../audit';
import { AccountType, VerificationLevel } from '../domain/enums';
import { AccountEntity } from '../infrastructure/account-wallet.entity';
import { AccountsRepository } from './accounts.repository';
import { AccountsService } from './accounts.service';
import { OtpDeliveryPort } from './otp-delivery.port';
import { OtpService } from './otp.service';
import { UnitOfWork } from '../../../common/infrastructure/unit-of-work';

const now = new Date('2026-12-14T10:00:00Z');
const tx = { marker: 'tx' };

const account = (overrides: Partial<AccountEntity> = {}): AccountEntity =>
  ({
    id: 'acc-1',
    type: AccountType.CUSTOMER,
    verificationLevel: VerificationLevel.BASIC,
    blocked: false,
    blockedUntil: null,
    fullName: 'Test Customer',
    phone: '+201000000001',
    email: null,
    shopName: null,
    terminalCode: null,
    createdAt: now,
    ...overrides,
  }) as AccountEntity;

const activeOtp = (attempts = 0) =>
  ({
    id: 'otp-1',
    accountId: 'acc-1',
    codeHash: 'hash',
    expiresAt: new Date(now.getTime() + 5 * 60 * 1000),
    consumedAt: null,
    attempts,
    createdAt: now,
  }) as never;

function setup(current: AccountEntity) {
  const repo = {
    findById: jest.fn().mockResolvedValue(current),
    findByIdForUpdate: jest.fn().mockResolvedValue(current),
    markVerified: jest.fn(),
    updateSecurityState: jest.fn(),
  };
  const uow = { run: jest.fn((work) => work(tx)) };
  const otp = {
    issue: jest.fn().mockResolvedValue({
      otpId: 'otp-1',
      code: '123456',
      expiresAt: new Date(now.getTime() + 5 * 60 * 1000),
    }),
    findActiveForAccount: jest.fn(),
    markConsumed: jest.fn(),
    incrementAttempts: jest.fn(),
    verifyCode: jest.fn(),
  };
  const limits = {
    dailyLimit: jest.fn(async (level: VerificationLevel) =>
      Money.of(level === VerificationLevel.VERIFIED ? '30000' : '5000'),
    ),
  };
  const clock = new FakeClock(now);
  const audit = { record: jest.fn() };
  const delivery = { deliver: jest.fn() };

  const service = new AccountsService(
    repo as unknown as AccountsRepository,
    uow as unknown as UnitOfWork,
    otp as unknown as OtpService,
    limits as unknown as LimitsConfig,
    clock,
    audit as unknown as AuditLogService,
    delivery as unknown as OtpDeliveryPort,
  );

  return { service, repo, uow, otp, limits, clock, audit, delivery };
}

describe('AccountsService (T2 part 2)', () => {
  it('persists a failed attempt and its audit record before reporting a bad OTP', async () => {
    const { service, otp, audit, repo } = setup(account());
    otp.findActiveForAccount.mockResolvedValue(activeOtp(1));
    otp.verifyCode.mockReturnValue(false);

    await expect(
      service.confirmVerificationOtp('acc-1', '000000'),
    ).rejects.toMatchObject({ code: 'OTP_INVALID_OR_EXPIRED' });

    expect(otp.incrementAttempts).toHaveBeenCalledWith('otp-1', tx);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'OTP_CONFIRM_FAILED' }),
      tx,
    );
    expect(repo.markVerified).not.toHaveBeenCalled();
  });

  it('upgrades the account and audits the verification on a correct OTP', async () => {
    const { service, otp, audit, repo } = setup(account());
    otp.findActiveForAccount.mockResolvedValue(activeOtp());
    otp.verifyCode.mockReturnValue(true);

    const result = await service.confirmVerificationOtp('acc-1', '123456');

    expect(result).toMatchObject({
      status: 'verified',
      verificationLevel: VerificationLevel.VERIFIED,
      dailyLimit: '30000.00',
    });
    expect(otp.markConsumed).toHaveBeenCalledWith('otp-1', tx);
    expect(repo.markVerified).toHaveBeenCalledWith('acc-1', tx);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'ACCOUNT_VERIFIED',
        oldValue: { verificationLevel: VerificationLevel.BASIC },
        newValue: { verificationLevel: VerificationLevel.VERIFIED },
      }),
      tx,
    );
  });

  it('ignores an expired temporary block in the security state', async () => {
    const { service } = setup(
      account({ blockedUntil: new Date(now.getTime() - 1000) }),
    );
    await expect(service.getSecurityState('acc-1')).resolves.toEqual({
      status: 'ACTIVE',
      blockedUntil: null,
      verificationLevel: 'BASIC',
    });
  });

  it('reports an active temporary block and its remaining time', async () => {
    const until = new Date(now.getTime() + 10 * 60 * 1000);
    const { service } = setup(account({ blockedUntil: until }));
    await expect(service.getSecurityState('acc-1')).resolves.toEqual({
      status: 'BLOCKED',
      blockedUntil: until,
      verificationLevel: 'BASIC',
    });
  });

  it('delivers the OTP only after the transaction has committed', async () => {
    const { service, otp, audit, delivery } = setup(account());
    const result = await service.requestVerificationOtp('acc-1');

    expect(result).toMatchObject({
      status: 'otp_sent',
      devOtpCode: '123456',
    });
    expect(otp.issue).toHaveBeenCalledWith('acc-1', tx);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'OTP_REQUESTED' }),
      tx,
    );
    expect(delivery.deliver).toHaveBeenCalledWith({
      accountId: 'acc-1',
      phone: '+201000000001',
      code: '123456',
      expiresAt: new Date(now.getTime() + 5 * 60 * 1000),
    });
  });

  it('does not issue or deliver an OTP for an already verified account', async () => {
    const { service, otp, delivery } = setup(
      account({ verificationLevel: VerificationLevel.VERIFIED }),
    );
    const result = await service.requestVerificationOtp('acc-1');

    expect(result).toMatchObject({ status: 'already_verified' });
    expect(otp.issue).not.toHaveBeenCalled();
    expect(delivery.deliver).not.toHaveBeenCalled();
  });

  describe('support account block/unblock', () => {
    const support = {
      actorId: 'credential-support',
      actorRole: 'SUPPORT',
    };

    it('blocks the account and audits the support actor, reason and state change', async () => {
      const { service, repo, audit, uow } = setup(account());

      const result = await service.blockAccountForSupport('acc-1', {
        actor: support,
        reason: '  suspected fraud  ',
      });

      expect(uow.run).toHaveBeenCalledTimes(1);
      expect(repo.findByIdForUpdate).toHaveBeenCalledWith('acc-1', tx);
      expect(repo.updateSecurityState).toHaveBeenCalledWith(
        'acc-1',
        { blocked: true },
        tx,
      );
      expect(audit.record).toHaveBeenCalledWith(
        {
          actorId: 'credential-support',
          actorRole: 'SUPPORT',
          action: 'ACCOUNT_SUPPORT_BLOCKED',
          entityType: 'account',
          entityId: 'acc-1',
          oldValue: { blocked: false, blockedUntil: null },
          newValue: { blocked: true, blockedUntil: null },
          reason: 'suspected fraud',
          referenceId: expect.any(String),
        },
        tx,
      );
      expect(result).toMatchObject({
        accountId: 'acc-1',
        blocked: true,
        blockedUntil: null,
        action: 'ACCOUNT_SUPPORT_BLOCKED',
        reason: 'suspected fraud',
        referenceId: expect.any(String),
      });
    });

    it('keeps an existing temporary block when support blocks manually', async () => {
      const until = new Date(now.getTime() + 10 * 60 * 1000);
      const { service, repo, audit } = setup(
        account({ blockedUntil: until }),
      );

      await service.blockAccountForSupport('acc-1', {
        actor: support,
        reason: 'fraud review',
        referenceId: ' TICKET-42 ',
      });

      expect(repo.updateSecurityState).toHaveBeenCalledWith(
        'acc-1',
        { blocked: true },
        tx,
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          oldValue: { blocked: false, blockedUntil: until.toISOString() },
          newValue: { blocked: true, blockedUntil: until.toISOString() },
          reason: 'fraud review',
          referenceId: 'TICKET-42',
        }),
        tx,
      );
    });

    it('unblocks by clearing both the manual flag and any temporary block', async () => {
      const until = new Date(now.getTime() + 10 * 60 * 1000);
      const { service, repo, audit } = setup(
        account({ blocked: true, blockedUntil: until }),
      );

      const result = await service.unblockAccountForSupport('acc-1', {
        actor: support,
        reason: 'case resolved',
        referenceId: 'TICKET-42',
      });

      expect(repo.updateSecurityState).toHaveBeenCalledWith(
        'acc-1',
        { blocked: false, blockedUntil: null },
        tx,
      );
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'ACCOUNT_SUPPORT_UNBLOCKED',
          oldValue: { blocked: true, blockedUntil: until.toISOString() },
          newValue: { blocked: false, blockedUntil: null },
          reason: 'case resolved',
          referenceId: 'TICKET-42',
        }),
        tx,
      );
      expect(result).toMatchObject({
        accountId: 'acc-1',
        blocked: false,
        blockedUntil: null,
      });
    });

    it('allows an unblock without a reason and records a generated reference', async () => {
      const { service, audit } = setup(account({ blocked: true }));

      const result = await service.unblockAccountForSupport('acc-1', {
        actor: support,
      });

      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'ACCOUNT_SUPPORT_UNBLOCKED',
          reason: undefined,
          referenceId: expect.any(String),
        }),
        tx,
      );
      expect(result.reason).toBeUndefined();
    });

    it('audits repeated actions even when the state does not change', async () => {
      const { service, repo, audit } = setup(account({ blocked: true }));

      await service.blockAccountForSupport('acc-1', {
        actor: support,
        reason: 'repeat block',
      });

      expect(repo.updateSecurityState).toHaveBeenCalledTimes(1);
      expect(audit.record).toHaveBeenCalledWith(
        expect.objectContaining({
          action: 'ACCOUNT_SUPPORT_BLOCKED',
          reason: 'repeat block',
        }),
        tx,
      );
    });

    it('rejects a blank block reason before opening a transaction', async () => {
      const { service, uow, repo, audit } = setup(account());

      await expect(
        service.blockAccountForSupport('acc-1', {
          actor: support,
          reason: '   ',
        }),
      ).rejects.toMatchObject({ code: 'INVALID_SUPPORT_REASON' });
      expect(uow.run).not.toHaveBeenCalled();
      expect(repo.updateSecurityState).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });

    it('rejects an invalid supplied audit reference', async () => {
      const { service, uow } = setup(account());

      await expect(
        service.blockAccountForSupport('acc-1', {
          actor: support,
          reason: 'fraud',
          referenceId: '   ',
        }),
      ).rejects.toMatchObject({ code: 'INVALID_SUPPORT_REFERENCE' });
      expect(uow.run).not.toHaveBeenCalled();
    });

    it('does not modify or audit an account that does not exist', async () => {
      const { service, repo, audit } = setup(account());
      repo.findByIdForUpdate.mockResolvedValue(null);

      await expect(
        service.blockAccountForSupport('missing', {
          actor: support,
          reason: 'fraud',
        }),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      expect(repo.updateSecurityState).not.toHaveBeenCalled();
      expect(audit.record).not.toHaveBeenCalled();
    });
  });
});
