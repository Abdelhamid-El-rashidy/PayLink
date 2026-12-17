import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../../../common/domain/errors';
import { Clock } from '../../../common/domain/clock';
import { Tx, UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import { LimitsConfig } from '../../../config/limits.config';
import { AuditLogService, AuditRecordInput } from '../../audit';
import type { AccountSecurityState } from '../../fees-commissions';
import { Account } from '../domain/account';
import { AccountType, VerificationLevel } from '../domain/enums';
import { OtpChallenge } from '../domain/otp';
import {
  normalizeSupportReference,
  requireSupportReason,
  SupportAccountAction,
  SUPPORT_BLOCK_ACTION,
  SUPPORT_UNBLOCK_ACTION,
} from '../domain/support-action';
import {
  AccountEntity,
  WalletEntity,
} from '../infrastructure/account-wallet.entity';
import { AccountsRepository, CreateAccountInput } from './accounts.repository';
import { OtpDeliveryInput, OtpDeliveryPort } from './otp-delivery.port';
import { OtpService } from './otp.service';

export interface CreatedAccountResult {
  account: AccountEntity;
  wallet: WalletEntity;
}

export interface AccountActor {
  actorId: string;
  actorRole: string;
}

interface SupportActionInput {
  actor: AccountActor;
  referenceId?: string;
}

export interface SupportBlockInput extends SupportActionInput {
  reason: string;
}

export interface SupportUnblockInput extends SupportActionInput {
  reason?: string;
}

export interface AccountSupportStatusView {
  accountId: string;
  blocked: boolean;
  blockedUntil: string | null;
  action: SupportAccountAction;
  reason?: string;
  referenceId: string;
}

type OtpRequestResult =
  | {
      status: 'already_verified';
      message: string;
      verificationLevel: VerificationLevel;
    }
  | {
      status: 'otp_sent';
      message: string;
      expiresAt: string;
      devOtpCode?: string;
    };

type OtpConfirmResult =
  | { kind: 'not_found' }
  | {
      kind: 'already_verified';
      verificationLevel: VerificationLevel;
      dailyLimit: string;
    }
  | { kind: 'invalid' }
  | {
      kind: 'verified';
      verificationLevel: VerificationLevel;
      dailyLimit: string;
    };

type ConfirmOtpResponse =
  | {
      status: 'already_verified';
      message: string;
      verificationLevel: VerificationLevel;
      dailyLimit: string;
    }
  | {
      status: 'verified';
      message: string;
      verificationLevel: VerificationLevel;
      dailyLimit: string;
    };

@Injectable()
export class AccountsService {
  constructor(
    private readonly repo: AccountsRepository,
    private readonly uow: UnitOfWork,
    private readonly otp: OtpService,
    private readonly limits: LimitsConfig,
    private readonly clock: Clock,
    private readonly audit: AuditLogService,
    private readonly delivery: OtpDeliveryPort,
  ) {}

  async createCustomerAccount(
    input: Omit<CreateAccountInput, 'type'>,
    tx: Tx,
  ): Promise<CreatedAccountResult> {
    const existing = await this.repo.findByPhone(input.phone, tx);
    if (existing) {
      throw new ConflictError(
        'Phone number is already registered',
        'PHONE_ALREADY_REGISTERED',
      );
    }
    const account = await this.repo.createAccount(
      { ...input, type: AccountType.CUSTOMER },
      tx,
    );
    const wallet = await this.repo.createWallet(account.id, tx);
    return { account, wallet };
  }

  async getAccountProfile(accountId: string) {
    return this.uow.run(async (tx) => {
      const entity = await this.repo.findById(accountId, tx);
      if (!entity) throw new NotFoundError('Account not found');
      const account = Account.from(entity);
      const dailyLimit = await this.limits.dailyLimit(
        account.verificationLevel,
      );
      return {
        accountId: account.id,
        type: account.type,
        verificationLevel: account.verificationLevel,
        blocked: account.isBlocked(this.clock.now()),
        fullName: entity.fullName,
        phone: entity.phone,
        email: entity.email,
        dailyLimit: dailyLimit.toString(),
        currency: 'EGP',
      };
    });
  }

  async requestVerificationOtp(
    accountId: string,
    actor?: AccountActor,
  ): Promise<OtpRequestResult> {
    const outcome = await this.uow.run(async (tx) => {
      const entity = await this.repo.findById(accountId, tx);
      if (!entity) throw new NotFoundError('Account not found');
      const account = Account.from(entity);
      if (account.verificationLevel === VerificationLevel.VERIFIED) {
        return {
          response: {
            status: 'already_verified' as const,
            message: 'Account is already verified',
            verificationLevel: account.verificationLevel,
          },
          delivery: null,
        };
      }

      const issued = await this.otp.issue(account.id, tx);
      await this.audit.record(
        {
          ...this.actorFor(account.id, actor),
          action: 'OTP_REQUESTED',
          entityType: 'account',
          entityId: account.id,
          referenceId: issued.otpId,
        },
        tx,
      );

      return {
        response: {
          status: 'otp_sent' as const,
          message: 'Verification OTP sent',
          expiresAt: issued.expiresAt.toISOString(),
          ...(process.env.NODE_ENV !== 'production'
            ? { devOtpCode: issued.code }
            : {}),
        },
        delivery: {
          accountId: account.id,
          phone: entity.phone,
          code: issued.code,
          expiresAt: issued.expiresAt,
        } satisfies OtpDeliveryInput,
      };
    });

    if (outcome.delivery) {
      await this.delivery.deliver(outcome.delivery);
    }
    return outcome.response;
  }

  async confirmVerificationOtp(
    accountId: string,
    code: string,
    actor?: AccountActor,
  ): Promise<ConfirmOtpResponse> {
    const outcome = await this.uow.run(
      async (tx): Promise<OtpConfirmResult> => {
        const entity = await this.repo.findById(accountId, tx);
        if (!entity) return { kind: 'not_found' };
        const account = Account.from(entity);
        if (account.verificationLevel === VerificationLevel.VERIFIED) {
          const dailyLimit = await this.limits.dailyLimit(
            account.verificationLevel,
          );
          return {
            kind: 'already_verified',
            verificationLevel: account.verificationLevel,
            dailyLimit: dailyLimit.toString(),
          };
        }

        const active = await this.otp.findActiveForAccount(account.id, tx);
        const challenge = active
          ? OtpChallenge.from({
              codeHash: active.codeHash,
              expiresAt: active.expiresAt,
              consumedAt: active.consumedAt,
              attempts: active.attempts,
            })
          : null;
        if (!active || !challenge || !challenge.canConfirm(this.clock.now())) {
          return { kind: 'invalid' };
        }

        if (!this.otp.verifyCode(code, active)) {
          await this.otp.incrementAttempts(active.id, tx);
          await this.audit.record(
            {
              ...this.actorFor(account.id, actor),
              action: 'OTP_CONFIRM_FAILED',
              entityType: 'account',
              entityId: account.id,
              reason: 'INVALID_CODE',
              referenceId: active.id,
            },
            tx,
          );
          return { kind: 'invalid' };
        }

        await this.otp.markConsumed(active.id, tx);
        await this.repo.markVerified(account.id, tx);
        const verified = account.upgradeToVerified();
        const dailyLimit = await this.limits.dailyLimit(
          verified.verificationLevel,
        );
        await this.audit.record(
          {
            ...this.actorFor(account.id, actor),
            action: 'ACCOUNT_VERIFIED',
            entityType: 'account',
            entityId: account.id,
            oldValue: { verificationLevel: account.verificationLevel },
            newValue: { verificationLevel: verified.verificationLevel },
            referenceId: active.id,
          },
          tx,
        );
        return {
          kind: 'verified',
          verificationLevel: verified.verificationLevel,
          dailyLimit: dailyLimit.toString(),
        };
      },
    );

    switch (outcome.kind) {
      case 'not_found':
        throw new NotFoundError('Account not found');
      case 'invalid':
        throw new BadRequestError(
          'OTP is invalid or expired. Request a new OTP.',
          'OTP_INVALID_OR_EXPIRED',
        );
      case 'already_verified':
        return {
          status: 'already_verified' as const,
          message: 'Account is already verified',
          verificationLevel: outcome.verificationLevel,
          dailyLimit: outcome.dailyLimit,
        };
      case 'verified':
        return {
          status: 'verified' as const,
          message: 'Account verified successfully',
          verificationLevel: outcome.verificationLevel,
          dailyLimit: outcome.dailyLimit,
        };
    }
  }

  async getSecurityState(
    accountId: string,
    tx?: Tx,
  ): Promise<AccountSecurityState> {
    const read = async (manager: Tx): Promise<AccountSecurityState> => {
      const entity = await this.repo.findById(accountId, manager);
      if (!entity) throw new NotFoundError('Account not found');
      const account = Account.from(entity);
      const now = this.clock.now();
      const blocked = account.isBlocked(now);
      const until = account.blockedUntil;
      return {
        status: blocked ? 'BLOCKED' : 'ACTIVE',
        blockedUntil:
          blocked && until && until.getTime() > now.getTime() ? until : null,
        verificationLevel: this.levelValue(account.verificationLevel),
      };
    };
    return tx ? read(tx) : this.uow.run(read);
  }

  /**
   * US-28: Support marks an account blocked. The manual flag is independent of any
   * temporary velocity block; the lock makes concurrent actions see a consistent old state.
   */
  async blockAccountForSupport(
    accountId: string,
    input: SupportBlockInput,
  ): Promise<AccountSupportStatusView> {
    const reason = requireSupportReason(input.reason);
    const referenceId = this.supportReference(input.referenceId);

    return this.uow.run(async (tx) => {
      const before = await this.requireLockedAccount(accountId, tx);
      const after = before.block();
      await this.repo.updateSecurityState(accountId, { blocked: true }, tx);
      await this.audit.record(
        this.supportAuditRecord(
          SUPPORT_BLOCK_ACTION,
          input.actor,
          before,
          after,
          reason,
          referenceId,
        ),
        tx,
      );
      return this.supportStatusView(
        accountId,
        after,
        SUPPORT_BLOCK_ACTION,
        reason,
        referenceId,
      );
    });
  }

  /** US-28: Support restores the account; both manual and temporary blocks are cleared. */
  async unblockAccountForSupport(
    accountId: string,
    input: SupportUnblockInput,
  ): Promise<AccountSupportStatusView> {
    const reason =
      input.reason === undefined
        ? undefined
        : requireSupportReason(input.reason);
    const referenceId = this.supportReference(input.referenceId);

    return this.uow.run(async (tx) => {
      const before = await this.requireLockedAccount(accountId, tx);
      const after = before.unblock();
      await this.repo.updateSecurityState(
        accountId,
        { blocked: false, blockedUntil: null },
        tx,
      );
      await this.audit.record(
        this.supportAuditRecord(
          SUPPORT_UNBLOCK_ACTION,
          input.actor,
          before,
          after,
          reason,
          referenceId,
        ),
        tx,
      );
      return this.supportStatusView(
        accountId,
        after,
        SUPPORT_UNBLOCK_ACTION,
        reason,
        referenceId,
      );
    });
  }

  async blockUntil(
    accountId: string,
    until: Date,
    reason: string,
    tx: Tx,
  ): Promise<void> {
    const entity = await this.repo.findById(accountId, tx);
    if (!entity) throw new NotFoundError('Account not found');
    await this.repo.updateSecurityState(accountId, { blockedUntil: until }, tx);
    await this.audit.record(
      {
        actorId: 'system',
        actorRole: 'SYSTEM',
        action: 'ACCOUNT_BLOCKED',
        entityType: 'account',
        entityId: accountId,
        reason,
        newValue: { blockedUntil: until.toISOString() },
      },
      tx,
    );
  }

  private async requireLockedAccount(
    accountId: string,
    tx: Tx,
  ): Promise<Account> {
    const entity = await this.repo.findByIdForUpdate(accountId, tx);
    if (!entity) throw new NotFoundError('Account not found');
    return Account.from(entity);
  }

  private supportReference(referenceId?: string): string {
    return normalizeSupportReference(referenceId) ?? randomUUID();
  }

  private supportAuditRecord(
    action: SupportAccountAction,
    actor: AccountActor,
    before: Account,
    after: Account,
    reason: string | undefined,
    referenceId: string,
  ): AuditRecordInput {
    return {
      ...actor,
      action,
      entityType: 'account',
      entityId: after.id,
      oldValue: {
        blocked: before.blocked,
        blockedUntil: this.isoOrNull(before.blockedUntil),
      },
      newValue: {
        blocked: after.blocked,
        blockedUntil: this.isoOrNull(after.blockedUntil),
      },
      reason,
      referenceId,
    };
  }

  private supportStatusView(
    accountId: string,
    account: Account,
    action: SupportAccountAction,
    reason: string | undefined,
    referenceId: string,
  ): AccountSupportStatusView {
    const now = this.clock.now();
    const until = account.blockedUntil;
    return {
      accountId,
      blocked: account.isBlocked(now),
      blockedUntil:
        until && until.getTime() > now.getTime() ? until.toISOString() : null,
      action,
      ...(reason === undefined ? {} : { reason }),
      referenceId,
    };
  }

  private isoOrNull(value: Date | null): string | null {
    return value ? value.toISOString() : null;
  }

  private actorFor(accountId: string, actor?: AccountActor): AccountActor {
    return actor ?? { actorId: accountId, actorRole: 'CUSTOMER' };
  }

  private levelValue(level: VerificationLevel): 'BASIC' | 'VERIFIED' {
    return level === VerificationLevel.VERIFIED ? 'VERIFIED' : 'BASIC';
  }
}
