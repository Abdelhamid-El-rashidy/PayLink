import { Injectable } from '@nestjs/common';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import {
  AccountEntity,
  WalletEntity,
} from '../infrastructure/account-wallet.entity';
import { AccountType, VerificationLevel } from '../domain/enums';

export interface CreateAccountInput {
  type: AccountType;
  fullName: string;
  phone: string;
  email?: string | null;
  shopName?: string | null;
  terminalCode?: string | null;
}

@Injectable()
export class AccountsRepository {
  async findByPhone(phone: string, tx: Tx): Promise<AccountEntity | null> {
    return tx.getRepository(AccountEntity).findOne({ where: { phone } });
  }

  async findById(id: string, tx: Tx): Promise<AccountEntity | null> {
    return tx.getRepository(AccountEntity).findOne({ where: { id } });
  }

  /** Serialises concurrent support block/unblock actions on the same account. */
  async findByIdForUpdate(id: string, tx: Tx): Promise<AccountEntity | null> {
    return tx
      .getRepository(AccountEntity)
      .createQueryBuilder('account')
      .where('account.id = :id', { id })
      .setLock('pessimistic_write')
      .getOne();
  }

  async createAccount(
    input: CreateAccountInput,
    tx: Tx,
  ): Promise<AccountEntity> {
    const repo = tx.getRepository(AccountEntity);
    const account = repo.create({
      type: input.type,
      verificationLevel: VerificationLevel.BASIC,
      blocked: false,
      blockedUntil: null,
      fullName: input.fullName,
      phone: input.phone,
      email: input.email ?? null,
      shopName: input.shopName ?? null,
      terminalCode: input.terminalCode ?? null,
    });
    return repo.save(account);
  }

  async createWallet(accountId: string, tx: Tx): Promise<WalletEntity> {
    const repo = tx.getRepository(WalletEntity);
    const wallet = repo.create({ accountId, currency: 'EGP' });
    return repo.save(wallet);
  }

  async findWalletByAccountId(
    accountId: string,
    tx: Tx,
  ): Promise<WalletEntity | null> {
    return tx.getRepository(WalletEntity).findOne({ where: { accountId } });
  }

  async markVerified(accountId: string, tx: Tx): Promise<void> {
    await tx
      .getRepository(AccountEntity)
      .update(
        { id: accountId },
        { verificationLevel: VerificationLevel.VERIFIED },
      );
  }

  async updateSecurityState(
    accountId: string,
    patch: { blocked?: boolean; blockedUntil?: Date | null },
    tx: Tx,
  ): Promise<void> {
    await tx.getRepository(AccountEntity).update({ id: accountId }, patch);
  }
}
