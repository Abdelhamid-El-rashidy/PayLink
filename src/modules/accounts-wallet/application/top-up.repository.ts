import { Money } from '../../../common/domain/money';
import { Tx } from '../../../common/infrastructure/unit-of-work';
import { TopUpChannel } from '../domain/top-up';

export type TopUpStatus = 'COMPLETED' | 'DECLINED';

export interface TopUpRecord {
  id: string;
  accountId: string;
  walletId: string;
  agentAccountId: string | null;
  channel: TopUpChannel;
  amount: Money;
  idempotencyKey: string;
  fingerprint: string;
  status: TopUpStatus;
  declineReason: string | null;
  ledgerEntryId: string | null;
  response: Record<string, unknown>;
  createdAt: Date;
  expiresAt: Date;
}

/** Stores the saved response used to replay a duplicate request within the key lifetime. */
export abstract class TopUpRepository {
  abstract findActive(
    accountId: string,
    idempotencyKey: string,
    now: Date,
    tx: Tx,
  ): Promise<TopUpRecord | null>;
  abstract insert(record: TopUpRecord, tx: Tx): Promise<TopUpRecord>;
  abstract complete(
    id: string,
    ledgerEntryId: string,
    response: Record<string, unknown>,
    tx: Tx,
  ): Promise<void>;
}
