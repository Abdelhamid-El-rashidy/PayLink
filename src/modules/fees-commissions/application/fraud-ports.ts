import { Money } from '../../../common/domain/money';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { VerificationLevel } from '../../accounts-wallet/domain/enums';

export type AccountSecurityState = {
  status: 'ACTIVE' | 'BLOCKED';
  blockedUntil: Date | null;
  verificationLevel: VerificationLevel;
};

export abstract class AccountSecurityPort {
  abstract getSecurityState(
    accountId: string,
    tx?: Tx,
  ): Promise<AccountSecurityState>;
  abstract blockUntil(
    accountId: string,
    until: Date,
    reason: string,
    tx: Tx,
  ): Promise<void>;
}

export interface DayBounds {
  start: Date;
  end: Date;
}

export abstract class PaymentStatsPort {
  abstract sumCompletedToday(
    accountId: string,
    day: DayBounds,
    tx?: Tx,
  ): Promise<Money>;
  abstract countFundsHeldSince(
    accountId: string,
    since: Date,
    tx?: Tx,
  ): Promise<number>;
}
