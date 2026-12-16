import { Injectable } from '@nestjs/common';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../../../common/domain/errors';
import { Tx, UnitOfWork } from '../../../common/infrastructure/unit-of-work';
import { LimitsConfig } from '../../../config/limits.config';
import { AccountType, VerificationLevel } from '../domain/enums';
import {
  AccountEntity,
  WalletEntity,
} from '../infrastructure/account-wallet.entity';
import { AccountsRepository, CreateAccountInput } from './accounts.repository';
import { OtpService } from './otp.service';

export interface CreatedAccountResult {
  account: AccountEntity;
  wallet: WalletEntity;
}

@Injectable()
export class AccountsService {
  constructor(
    private readonly repo: AccountsRepository,
    private readonly uow: UnitOfWork,
    private readonly otp: OtpService,
    private readonly limits: LimitsConfig,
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
      const account = await this.repo.findById(accountId, tx);
      if (!account) throw new NotFoundError('Account not found');
      const dailyLimit = await this.limits.dailyLimit(
        account.verificationLevel,
      );
      return {
        accountId: account.id,
        type: account.type,
        verificationLevel: account.verificationLevel,
        blocked: account.blocked,
        fullName: account.fullName,
        phone: account.phone,
        email: account.email,
        dailyLimit: dailyLimit.toString(),
        currency: 'EGP',
      };
    });
  }

  async requestVerificationOtp(accountId: string) {
    return this.uow.run(async (tx) => {
      const account = await this.repo.findById(accountId, tx);
      if (!account) throw new NotFoundError('Account not found');
      if (account.verificationLevel === VerificationLevel.VERIFIED) {
        return {
          status: 'already_verified' as const,
          message: 'Account is already verified',
          verificationLevel: account.verificationLevel,
        };
      }
      const issued = await this.otp.issue(account.id, tx);
      return {
        status: 'otp_sent' as const,
        message: 'Verification OTP sent',
        expiresAt: issued.expiresAt.toISOString(),
        ...(process.env.NODE_ENV !== 'production'
          ? { devOtpCode: issued.code }
          : {}),
      };
    });
  }

  async confirmVerificationOtp(accountId: string, code: string) {
    return this.uow.run(async (tx) => {
      const account = await this.repo.findById(accountId, tx);
      if (!account) throw new NotFoundError('Account not found');
      if (account.verificationLevel === VerificationLevel.VERIFIED) {
        const dailyLimit = await this.limits.dailyLimit(
          account.verificationLevel,
        );
        return {
          status: 'already_verified' as const,
          message: 'Account is already verified',
          verificationLevel: account.verificationLevel,
          dailyLimit: dailyLimit.toString(),
        };
      }

      const active = await this.otp.findActiveForAccount(account.id, tx);
      if (
        !active ||
        this.otp.isExpired(active) ||
        this.otp.isExhausted(active)
      ) {
        throw new BadRequestError(
          'OTP is invalid or expired. Request a new OTP.',
          'OTP_INVALID_OR_EXPIRED',
        );
      }

      if (!this.otp.verifyCode(code, active)) {
        await this.otp.incrementAttempts(active.id, active.attempts, tx);
        throw new BadRequestError(
          'OTP is invalid or expired. Request a new OTP.',
          'OTP_INVALID_OR_EXPIRED',
        );
      }

      await this.otp.markConsumed(active.id, tx);
      await this.repo.markVerified(account.id, tx);
      const dailyLimit = await this.limits.dailyLimit(
        VerificationLevel.VERIFIED,
      );
      return {
        status: 'verified' as const,
        message: 'Account verified successfully',
        verificationLevel: VerificationLevel.VERIFIED,
        dailyLimit: dailyLimit.toString(),
      };
    });
  }
}
