import {
  Column,
  CreateDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { moneyTransformer } from '../../../common/infrastructure/money.transformer';
import { Money } from '../../../common/domain/money';
import { BillerEntity } from './biller.entity';
import { BillerServiceFieldEntity } from './biller-service-field.entity';

@Entity('biller_service')
export class BillerServiceEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'service_id' })
  id: string;

  @Column({ name: 'biller_id', type: 'uuid' })
  billerId: string;

  @ManyToOne(() => BillerEntity, (b) => b.services, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'biller_id' })
  biller: BillerEntity;

  @Column({ name: 'service_type', type: 'varchar' })
  serviceType: string;

  @Column({ name: 'name', type: 'varchar' })
  name: string;

  @Column({ name: 'subscriber_label', type: 'varchar', nullable: true })
  subscriberLabel: string | null;

  @Column({
    name: 'min_amount',
    type: 'numeric',
    precision: 18,
    scale: 2,
    transformer: moneyTransformer,
  })
  minAmount: Money;

  @Column({
    name: 'max_amount',
    type: 'numeric',
    precision: 18,
    scale: 2,
    transformer: moneyTransformer,
  })
  maxAmount: Money;

  @Column({ name: 'active', type: 'boolean', default: true })
  active: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @OneToMany(() => BillerServiceFieldEntity, (f) => f.service, {
    cascade: true,
  })
  fields: BillerServiceFieldEntity[];
}
