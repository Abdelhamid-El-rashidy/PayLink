import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { Money } from '../../../common/domain/money';
import { moneyTransformer } from '../../../common/infrastructure/money.transformer';
import { TopUpChannel } from '../domain/top-up';
import { TopUpStatus } from '../application/top-up.repository';

/** Idempotency store + record of the saved top-up result (24h key lifetime). */
@Entity({ name: 'top_up' })
export class TopUpEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'top_up_id' })
  id: string;

  @Column({ name: 'account_id', type: 'uuid' })
  accountId: string;

  @Column({ name: 'wallet_id', type: 'uuid' })
  walletId: string;

  @Column({ name: 'agent_account_id', type: 'uuid', nullable: true })
  agentAccountId: string | null;

  @Column({
    type: 'enum',
    enum: ['CARD', 'AGENT_CASH'],
    enumName: 'top_up_channel_enum',
  })
  channel: TopUpChannel;

  @Column({
    type: 'numeric',
    precision: 18,
    scale: 2,
    transformer: moneyTransformer,
  })
  amount: Money;

  @Column({ name: 'idempotency_key', type: 'varchar', length: 200 })
  idempotencyKey: string;

  @Column({ type: 'varchar', length: 100 })
  fingerprint: string;

  @Column({
    type: 'enum',
    enum: ['COMPLETED', 'DECLINED'],
    enumName: 'top_up_status_enum',
  })
  status: TopUpStatus;

  @Column({
    name: 'decline_reason',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  declineReason: string | null;

  @Column({ name: 'ledger_entry_id', type: 'uuid', nullable: true })
  ledgerEntryId: string | null;

  @Column({ type: 'jsonb' })
  response: Record<string, unknown>;

  @Column({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;
}
