import { Column, Entity, PrimaryGeneratedColumn } from 'typeorm';
import { moneyTransformer } from '../../../common/infrastructure/money.transformer';
import { Money } from '../../../common/domain/money';

@Entity('promotion')
export class PromotionEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'promotion_id' })
  id: string;

  @Column({ name: 'biller_id', type: 'uuid' })
  billerId: string;

  @Column({ name: 'start_date', type: 'date' })
  startDate: string;

  @Column({ name: 'end_date', type: 'date' })
  endDate: string;

  @Column({
    name: 'fee_override',
    type: 'numeric',
    precision: 18,
    scale: 2,
    default: 0,
    transformer: moneyTransformer,
  })
  feeOverride: Money;

  @Column({ name: 'active', type: 'boolean', default: true })
  active: boolean;
}
