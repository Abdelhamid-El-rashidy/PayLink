import { Injectable } from '@nestjs/common';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import {
  AccountSecurityPort,
  AccountSecurityState,
} from '../application/fraud-ports';

@Injectable()
export class NoopAccountSecurityAdapter extends AccountSecurityPort {
  async getSecurityState(
    _accountId: string,
    _tx?: Tx,
  ): Promise<AccountSecurityState> {
    return {
      status: 'ACTIVE',
      blockedUntil: null,
      verificationLevel: 'BASIC',
    };
  }

  async blockUntil(
    _accountId: string,
    _until: Date,
    _reason: string,
    _tx: Tx,
  ): Promise<void> {
    // No-op until Accounts/Payments integration wires a real security adapter.
  }
}
