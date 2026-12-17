import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Money } from '../../../common/domain/money';
import { moneyTransformer } from '../../../common/infrastructure/money.transformer';
import { LedgerEntryType } from '../domain/enums';

/** Append-only; a DB trigger rejects UPDATE and DELETE. Never a stored balance column. */
@Entity({ name: 'ledger_entry' })
export class LedgerEntryEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'entry_id' })
  id: string;

  @Column({ name: 'wallet_id', type: 'uuid' })
  walletId: string;

  @Column({
    name: 'entry_type',
    type: 'enum',
    enum: LedgerEntryType,
    enumName: 'ledger_entry_type_enum',
  })
  type: LedgerEntryType;

  @Column({
    type: 'numeric',
    precision: 18,
    scale: 2,
    transformer: moneyTransformer,
  })
  amount: Money;

  @Column({ name: 'reference_id', type: 'varchar', length: 200 })
  referenceId: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
