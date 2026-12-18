import {
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  Column,
  Index,
} from 'typeorm';
import { PaymentState } from '../domain/payment-state';

@Entity('payment_state_history')
@Index('idx_payment_state_history_payment', ['paymentId', 'createdAt'])
export class PaymentStateHistoryEntity {
  @PrimaryGeneratedColumn('uuid', { name: 'history_id' })
  id: string;

  @Column({ name: 'payment_id', type: 'uuid' })
  paymentId: string;

  @Column({ name: 'from_state', type: 'varchar', length: 16, nullable: true })
  fromState: PaymentState | null;

  @Column({ name: 'to_state', type: 'varchar', length: 16 })
  toState: PaymentState;

  @Column({ type: 'varchar', length: 255, nullable: true })
  reason: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
