import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { moneyTransformer } from '../../../common/infrastructure/money.transformer';
import { Money } from '../../../common/domain/money';

@Entity('fee_rule')
export class FeeRuleEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'rule_id' })
  id: string;

  @Column({ name: 'biller_id', type: 'uuid', nullable: true })
  billerId: string | null;

  @Column({ name: 'service_type', type: 'varchar' })
  serviceType: string;

  @Column({ name: 'kind', type: 'varchar' })
  kind: string;

  @Column({
    name: 'fixed_amount',
    type: 'numeric',
    precision: 18,
    scale: 2,
    nullable: true,
    transformer: moneyTransformer,
  })
  fixedAmount: Money | null;

  @Column({ name: 'rate_percent', type: 'varchar', nullable: true })
  ratePercent: string | null;

  @Column({
    name: 'min_fee',
    type: 'numeric',
    precision: 18,
    scale: 2,
    nullable: true,
    transformer: moneyTransformer,
  })
  minFee: Money | null;

  @Column({ name: 'tiers_json', type: 'jsonb', nullable: true })
  tiersJson: Array<{ upToInclusive: string | null; fee: string }> | null;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
