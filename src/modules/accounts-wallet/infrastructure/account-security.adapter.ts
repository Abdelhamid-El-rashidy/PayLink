import { Injectable } from '@nestjs/common';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import {
  AccountSecurityPort,
  AccountSecurityState,
} from '../../fees-commissions';
import { AccountsService } from '../application/accounts.service';

/** Real P1 implementation of the port P2's fraud checks depend on. */
@Injectable()
export class DbAccountSecurityAdapter extends AccountSecurityPort {
  constructor(private readonly accounts: AccountsService) {
    super();
  }

  getSecurityState(accountId: string, tx?: Tx): Promise<AccountSecurityState> {
    return this.accounts.getSecurityState(accountId, tx);
  }

  blockUntil(
    accountId: string,
    until: Date,
    reason: string,
    tx: Tx,
  ): Promise<void> {
    return this.accounts.blockUntil(accountId, until, reason, tx);
  }
}
