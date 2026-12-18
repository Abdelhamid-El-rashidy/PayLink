import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  AccountContact,
  AccountContactPort,
} from '../../../common/ports/account-contact.port';
import { AccountsRepository } from '../../accounts-wallet';

@Injectable()
export class AccountsContactAdapter extends AccountContactPort {
  constructor(
    private readonly accounts: AccountsRepository,
    private readonly dataSource: DataSource,
  ) {
    super();
  }

  async getContact(accountId: string): Promise<AccountContact | null> {
    const account = await this.accounts.findById(
      accountId,
      this.dataSource.manager,
    );
    if (!account) return null;
    return {
      accountId,
      phone: account.phone,
      email: account.email ?? undefined,
    };
  }
}
