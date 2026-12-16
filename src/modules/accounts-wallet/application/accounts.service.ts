import { Injectable } from '@nestjs/common';
import { ConflictError } from '../../../common/domain/errors';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { AccountType } from '../domain/enums';
import { AccountsRepository, CreateAccountInput } from './accounts.repository';
import {
  AccountEntity,
  WalletEntity,
} from '../infrastructure/account-wallet.entity';

export interface CreatedAccountResult {
  account: AccountEntity;
  wallet: WalletEntity;
}

@Injectable()
export class AccountsService {
  constructor(private readonly repo: AccountsRepository) {}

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
}
